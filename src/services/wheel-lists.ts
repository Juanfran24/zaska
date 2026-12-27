import { useSyncExternalStore } from 'react';

import { storage, storageKeys, type KeyValueStore } from './storage';

export const wheelListLimits = {
  minOptions: 2,
  maxOptions: 24,
  /** Caracteres. Una opción más larga no se lee en una porción. */
  maxOptionLength: 40,
  maxNameLength: 40,
} as const;

export interface WheelListDraft {
  readonly name: string;
  readonly options: readonly string[];
}

export interface WheelList extends WheelListDraft {
  readonly id: string;
  /** Viene con la app: no se edita ni se borra, se duplica. */
  readonly builtIn: boolean;
}

export type WheelListIssue =
  | { readonly kind: 'blank-name' }
  | { readonly kind: 'long-name' }
  | { readonly kind: 'too-few-options'; readonly missing: number }
  | { readonly kind: 'too-many-options'; readonly extra: number }
  | { readonly kind: 'long-option'; readonly option: string };

export interface WheelListsState {
  readonly lists: readonly WheelList[];
  readonly selected: WheelList;
  /** Hay datos guardados que no se pudieron leer. Siguen intactos en el almacén. */
  readonly hasUnreadableData: boolean;
}

const defaultList: WheelList = {
  id: 'builtin-food',
  name: '¿Qué comemos?',
  builtIn: true,
  options: [
    'Pizza',
    'Hamburguesas',
    'Sushi',
    'Tacos',
    'Pasta',
    'Pollo asado',
    'Ensalada de verdad',
    'Desayuno para cenar',
    'Lo que quede en casa',
    'Cocina quien preguntó',
  ],
};

const builtInLists: readonly WheelList[] = [
  defaultList,
  {
    id: 'builtin-truth-or-dare',
    name: 'Verdad o reto',
    builtIn: true,
    // Concretas, para jugar sin inventar nada, y cortas, para leerse en la porción.
    options: [
      'Verdad: tu peor excusa',
      'Reto: habla cantando',
      'Verdad: tu gran manía',
      'Reto: baila sin música',
      'Verdad: un miedo tonto',
      'Reto: imita a alguien',
      'Verdad: tu último lío',
      'Reto: di un refrán',
      'Verdad: tu peor regalo',
      'Reto: haz de estatua',
    ],
  },
  {
    id: 'builtin-movies',
    name: 'Películas',
    builtIn: true,
    options: [
      'De risa tonta',
      'Terror con luz',
      'Animada',
      'Ciencia ficción',
      'Acción sin pensar',
      'De llorar a gusto',
      'Misterio',
      'Musical con coro',
      'La de siempre',
      'Con hechos reales',
      'Elige el más callado',
    ],
  },
];

/** Formato guardado. Si cambia, sube la versión y migra desde la anterior. */
const schemaVersion = 1;

interface StoredLists {
  readonly nextId: number;
  readonly lists: readonly WheelList[];
  /** El texto guardado contiene algo que esta versión no entiende. */
  readonly lossy: boolean;
}

const customIdPattern = /^custom-(\d+)$/;

/** Una opción por línea. Las líneas en blanco no cuentan. */
export function parseOptions(text: string): string[] {
  return text
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line !== '');
}

/** Primer problema que impide guardar la lista, o null si es válida. */
export function findListIssue({ name, options }: WheelListDraft): WheelListIssue | null {
  const { minOptions, maxOptions, maxOptionLength, maxNameLength } = wheelListLimits;
  const filled = options.filter((option) => option.trim() !== '');
  const longOption = filled.find((option) => option.trim().length > maxOptionLength);

  if (name.trim() === '') return { kind: 'blank-name' };
  if (name.trim().length > maxNameLength) return { kind: 'long-name' };
  if (filled.length < minOptions) {
    return { kind: 'too-few-options', missing: minOptions - filled.length };
  }
  if (filled.length > maxOptions) {
    return { kind: 'too-many-options', extra: filled.length - maxOptions };
  }
  if (longOption !== undefined) return { kind: 'long-option', option: longOption.trim() };
  return null;
}

function normalizeDraft(draft: WheelListDraft): WheelListDraft {
  const issue = findListIssue(draft);
  if (issue) throw new RangeError(`Lista no válida: ${issue.kind}`);
  return {
    name: draft.name.trim(),
    options: draft.options.map((option) => option.trim()).filter((option) => option !== ''),
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function parseStoredList(value: unknown): WheelList | null {
  if (!isRecord(value)) return null;
  const { id, name, options } = value;
  if (typeof id !== 'string' || !customIdPattern.test(id) || typeof name !== 'string') return null;
  if (!Array.isArray(options)) return null;
  const texts = options.filter((option): option is string => typeof option === 'string');
  if (texts.length !== options.length || findListIssue({ name, options: texts })) return null;
  return { id, name, options: texts, builtIn: false };
}

function parseStoredLists(raw: string | undefined): StoredLists {
  if (raw === undefined) return { nextId: 1, lists: [], lossy: false };

  const unreadable: StoredLists = { nextId: 1, lists: [], lossy: true };
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return unreadable;
  }
  if (!isRecord(data) || data.version !== schemaVersion || !Array.isArray(data.lists)) {
    return unreadable;
  }

  const byId = new Map<string, WheelList>();
  for (const entry of data.lists) {
    const list = parseStoredList(entry);
    if (list && !byId.has(list.id)) byId.set(list.id, list);
  }
  const lists = [...byId.values()];
  const highestId = Math.max(0, ...lists.map(({ id }) => Number(customIdPattern.exec(id)?.[1])));
  const storedNextId = Number.isSafeInteger(data.nextId) ? Number(data.nextId) : 1;
  return {
    nextId: Math.max(storedNextId, highestId + 1),
    lists,
    lossy: lists.length !== data.lists.length,
  };
}

export type WheelListsStore = ReturnType<typeof createWheelListsStore>;

export function createWheelListsStore(store: KeyValueStore) {
  let cache:
    { raw: string | undefined; selectedId: string | undefined; state: WheelListsState } | undefined;

  const readStored = () => parseStoredLists(store.getString(storageKeys.wheelLists));

  /** Referencia estable mientras no cambie lo guardado, como exige useSyncExternalStore. */
  const getState = (): WheelListsState => {
    const raw = store.getString(storageKeys.wheelLists);
    const selectedId = store.getString(storageKeys.wheelSelectedList);
    if (cache && cache.raw === raw && cache.selectedId === selectedId) return cache.state;

    const stored = parseStoredLists(raw);
    const lists = [...builtInLists, ...stored.lists];
    const state: WheelListsState = {
      lists,
      selected: lists.find(({ id }) => id === selectedId) ?? defaultList,
      hasUnreadableData: stored.lossy,
    };
    cache = { raw, selectedId, state };
    return state;
  };

  /** Antes de sobrescribir algo que no se entiende, lo aparta en una clave propia. */
  const backUpUnreadableData = () => {
    const raw = store.getString(storageKeys.wheelLists);
    if (raw === undefined || !parseStoredLists(raw).lossy) return;
    let copy = 1;
    const backupKey = () => `${storageKeys.wheelLists}.backup-${copy}`;
    while (store.getString(backupKey()) !== undefined) copy++;
    store.setString(backupKey(), raw);
  };

  const write = (lists: readonly WheelList[], nextId: number) => {
    backUpUnreadableData();
    store.setString(
      storageKeys.wheelLists,
      JSON.stringify({
        version: schemaVersion,
        nextId,
        lists: lists.map(({ id, name, options }) => ({ id, name, options })),
      }),
    );
  };

  const findList = (id: string) => getState().lists.find((list) => list.id === id);

  const create = (draft: WheelListDraft): WheelList => {
    const { lists, nextId } = readStored();
    const list: WheelList = { ...normalizeDraft(draft), id: `custom-${nextId}`, builtIn: false };
    write([...lists, list], nextId + 1);
    return list;
  };

  const copyName = (name: string): string => {
    const names = new Set(getState().lists.map((list) => list.name));
    for (let copy = 1; ; copy++) {
      const suffix = copy === 1 ? ' (copia)' : ` (copia ${copy})`;
      const base = name.slice(0, wheelListLimits.maxNameLength - suffix.length).trimEnd();
      if (!names.has(base + suffix)) return base + suffix;
    }
  };

  return {
    getState,
    findList,
    create,

    update(id: string, draft: WheelListDraft): WheelList {
      const { lists, nextId } = readStored();
      if (!lists.some((list) => list.id === id)) {
        throw new RangeError(`No hay una lista propia con id ${id}`);
      }
      const updated: WheelList = { ...normalizeDraft(draft), id, builtIn: false };
      write(
        lists.map((list) => (list.id === id ? updated : list)),
        nextId,
      );
      return updated;
    },

    duplicate(id: string): WheelList {
      const source = findList(id);
      if (!source) throw new RangeError(`No hay una lista con id ${id}`);
      return create({ name: copyName(source.name), options: source.options });
    },

    /** Sin efecto sobre las listas incluidas o ya borradas. */
    remove(id: string): void {
      const { lists, nextId } = readStored();
      const remaining = lists.filter((list) => list.id !== id);
      if (remaining.length !== lists.length) write(remaining, nextId);
    },

    select(id: string): void {
      if (findList(id)) store.setString(storageKeys.wheelSelectedList, id);
    },

    subscribe(listener: () => void): () => void {
      const cancelLists = store.subscribe(storageKeys.wheelLists, listener);
      const cancelSelected = store.subscribe(storageKeys.wheelSelectedList, listener);
      return () => {
        cancelLists();
        cancelSelected();
      };
    },
  };
}

export const wheelLists: WheelListsStore = createWheelListsStore(storage);

export function useWheelLists(): WheelListsState {
  return useSyncExternalStore(wheelLists.subscribe, wheelLists.getState);
}
