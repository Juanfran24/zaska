import { createMMKV } from 'react-native-mmkv';

import { createPersistentStore, storageKeys } from '@/services/storage';
import {
  createWheelListsStore,
  findListIssue,
  parseOptions,
  wheelListLimits,
} from '@/services/wheel-lists';

const draft = { name: 'Limpieza', options: ['Platos', 'Baño'] };
const optionsOf = (count: number) => Array.from({ length: count }, (_, i) => `Opción ${i + 1}`);

function setup(raw?: string) {
  const store = createPersistentStore(createMMKV({ id: 'test' }));
  if (raw !== undefined) store.setString(storageKeys.wheelLists, raw);
  return { store, lists: createWheelListsStore(store) };
}

const customLists = ({ lists }: ReturnType<typeof setup>) =>
  lists.getState().lists.filter((list) => !list.builtIn);

describe('listas incluidas', () => {
  it('están disponibles, son válidas y la primera sale elegida', () => {
    const { lists } = setup();
    const { lists: all, selected, hasUnreadableData } = lists.getState();
    expect(all.map((list) => list.name)).toEqual(['¿Qué comemos?', 'Verdad o reto', 'Películas']);
    expect(selected).toBe(all[0]);
    expect(hasUnreadableData).toBe(false);
    for (const list of all) {
      expect(findListIssue(list)).toBeNull();
      expect(new Set(list.options).size).toBe(list.options.length);
      // Se leen seguidas, como enumeración.
      expect(list.options.join('')).not.toContain(',');
    }
  });

  it('no se editan ni se borran, pero se duplican', () => {
    const { lists } = setup();
    const movies = lists.getState().lists[2]!;
    expect(() => lists.update(movies.id, draft)).toThrow(RangeError);
    lists.remove(movies.id);
    expect(lists.findList(movies.id)).toBe(movies);

    const copy = lists.duplicate(movies.id);
    expect(copy).toMatchObject({ name: 'Películas (copia)', builtIn: false });
    expect(copy.options).toEqual(movies.options);
    expect(lists.duplicate(movies.id).name).toBe('Películas (copia 2)');
  });
});

describe('listas propias', () => {
  it('sobreviven a reabrir la app, limpias de espacios y líneas en blanco', () => {
    const { store, lists } = setup();
    const created = lists.create({ name: '  Limpieza ', options: [' Platos', '', 'Baño  '] });
    lists.select(created.id);

    const reopened = createWheelListsStore(store).getState();
    expect(reopened.selected).toEqual({ ...draft, id: created.id, builtIn: false });
  });

  it('editar conserva el id y la posición', () => {
    const context = setup();
    const first = context.lists.create(draft);
    const second = context.lists.create({ ...draft, name: 'Otra' });
    context.lists.update(first.id, { name: 'Nueva', options: ['A', 'B', 'C'] });
    expect(customLists(context).map(({ id, name }) => [id, name])).toEqual([
      [first.id, 'Nueva'],
      [second.id, 'Otra'],
    ]);
  });

  it('un id borrado no se reutiliza', () => {
    const { lists } = setup();
    const removed = lists.create(draft);
    lists.remove(removed.id);
    expect(lists.create(draft).id).not.toBe(removed.id);
  });

  it('borrar la elegida vuelve a la lista por defecto', () => {
    const { lists } = setup();
    const created = lists.create(draft);
    lists.select(created.id);
    lists.remove(created.id);
    expect(lists.getState().selected.id).toBe('builtin-food');
  });

  it('ignora elegir una lista que no existe', () => {
    const { lists } = setup();
    lists.select('custom-99');
    expect(lists.getState().selected.id).toBe('builtin-food');
  });

  it('el nombre de una copia no supera el límite', () => {
    const { lists } = setup();
    const name = 'n'.repeat(wheelListLimits.maxNameLength);
    const copy = lists.duplicate(lists.create({ ...draft, name }).id);
    expect(copy.name).toHaveLength(wheelListLimits.maxNameLength);
    expect(copy.name.endsWith(' (copia)')).toBe(true);
  });

  it('rechaza guardar una lista no válida sin tocar lo guardado', () => {
    const { store, lists } = setup();
    const { id } = lists.create(draft);
    const before = store.getString(storageKeys.wheelLists);
    expect(() => lists.create({ name: ' ', options: ['A', 'B'] })).toThrow(RangeError);
    expect(() => lists.update(id, { name: 'X', options: ['A', '  '] })).toThrow(RangeError);
    expect(store.getString(storageKeys.wheelLists)).toBe(before);
  });
});

describe('findListIssue', () => {
  it('acepta de 2 a 24 opciones, incluidos los extremos', () => {
    expect(findListIssue({ name: 'L', options: optionsOf(2) })).toBeNull();
    expect(findListIssue({ name: 'L', options: optionsOf(24) })).toBeNull();
    expect(findListIssue({ name: 'L', options: ['A', ' '] })).toEqual({
      kind: 'too-few-options',
      missing: 1,
    });
    expect(findListIssue({ name: 'L', options: optionsOf(26) })).toEqual({
      kind: 'too-many-options',
      extra: 2,
    });
  });

  it('señala nombres vacíos y textos demasiado largos', () => {
    const long = 'x'.repeat(41);
    expect(findListIssue({ ...draft, name: ' \t' })).toEqual({ kind: 'blank-name' });
    expect(findListIssue({ ...draft, name: long })).toEqual({ kind: 'long-name' });
    expect(findListIssue({ ...draft, options: ['A', long] })).toEqual({
      kind: 'long-option',
      option: long,
    });
  });
});

it('parseOptions lee una opción por línea, también con saltos de Windows', () => {
  expect(parseOptions(' Pizza \r\n\n  \nTacos\n')).toEqual(['Pizza', 'Tacos']);
});

describe('datos que no se entienden', () => {
  const valid = { id: 'custom-3', name: 'Buena', options: ['A', 'B'] };
  const backupKey = `${storageKeys.wheelLists}.backup-1`;

  it.each([
    ['JSON cortado', '{"version":1,"lists":[{"id"'],
    ['texto vacío', ''],
    ['null', 'null'],
    ['una lista suelta', '[]'],
    ['versión futura', JSON.stringify({ version: 2, lists: [valid] })],
    ['sin listas', JSON.stringify({ version: 1 })],
  ])('%s: arranca con las incluidas y no toca lo guardado', (_name, raw) => {
    const { store, lists } = setup(raw);
    const state = lists.getState();
    expect(state.lists.every((list) => list.builtIn)).toBe(true);
    expect(state.hasUnreadableData).toBe(true);
    expect(store.getString(storageKeys.wheelLists)).toBe(raw);
  });

  it('antes de escribir encima guarda una copia, sin pisar las anteriores', () => {
    const { store, lists } = setup('roto');
    lists.create(draft);
    expect(store.getString(backupKey)).toBe('roto');
    expect(lists.getState().hasUnreadableData).toBe(false);

    store.setString(storageKeys.wheelLists, 'roto otra vez');
    lists.create(draft);
    expect(store.getString(backupKey)).toBe('roto');
    expect(store.getString(`${storageKeys.wheelLists}.backup-2`)).toBe('roto otra vez');
  });

  it('rescata las listas buenas y aparta el original al guardar', () => {
    const raw = JSON.stringify({
      version: 1,
      nextId: 'x',
      lists: [
        valid,
        null,
        { ...valid, name: 'Id repetido' },
        { ...valid, id: 'builtin-food' },
        { ...valid, id: 'custom-4', options: ['A', 7] },
        { ...valid, id: 'custom-5', options: ['Sola'] },
      ],
    });
    const context = setup(raw);
    expect(customLists(context)).toEqual([{ ...valid, builtIn: false }]);
    expect(context.lists.getState().hasUnreadableData).toBe(true);

    expect(context.lists.create(draft).id).toBe('custom-4');
    expect(context.store.getString(backupKey)).toBe(raw);
  });

  it('no hace copias de datos sanos', () => {
    const { store, lists } = setup();
    lists.create(draft);
    lists.create(draft);
    expect(store.getString(backupKey)).toBeUndefined();
  });
});

describe('suscripción', () => {
  it('avisa de cambios en listas y elección, con referencias estables entre cambios', () => {
    const { lists } = setup();
    const listener = jest.fn();
    const cancel = lists.subscribe(listener);
    const before = lists.getState();
    expect(lists.getState()).toBe(before);

    const { id } = lists.create(draft);
    lists.select(id);
    expect(listener).toHaveBeenCalledTimes(2);
    expect(lists.getState()).not.toBe(before);

    cancel();
    lists.remove(id);
    expect(listener).toHaveBeenCalledTimes(2);
  });
});
