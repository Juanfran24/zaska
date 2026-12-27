import { createMMKV, type MMKV } from 'react-native-mmkv';

export interface KeyValueStore {
  getString(key: string): string | undefined;
  setString(key: string, value: string): void;
  getBoolean(key: string): boolean | undefined;
  setBoolean(key: string, value: boolean): void;
  remove(key: string): void;
  /** Avisa cuando la clave cambia o se elimina. Devuelve la función para cancelar. */
  subscribe(key: string, listener: () => void): () => void;
}

/** Todas las claves persistidas de la app, para evitar colisiones entre módulos. */
export const storageKeys = {
  soundEnabled: 'settings.sound',
  hapticsEnabled: 'settings.haptics',
  wheelLists: 'wheel.lists',
  wheelSelectedList: 'wheel.selectedList',
} as const;

/** Adapta MMKV al contrato de la app: nadie más conoce la librería. */
export function createPersistentStore(mmkv: MMKV): KeyValueStore {
  return {
    getString: (key) => mmkv.getString(key),
    setString: (key, value) => mmkv.set(key, value),
    getBoolean: (key) => mmkv.getBoolean(key),
    setBoolean: (key, value) => mmkv.set(key, value),
    remove: (key) => {
      mmkv.remove(key);
    },
    subscribe: (key, listener) => {
      const subscription = mmkv.addOnValueChangedListener((changedKey) => {
        if (changedKey === key) listener();
      });
      return () => subscription.remove();
    },
  };
}

/** Instancia única de la app. Lee y escribe de forma síncrona y sobrevive al cierre. */
export const storage: KeyValueStore = createPersistentStore(createMMKV({ id: 'zaska' }));
