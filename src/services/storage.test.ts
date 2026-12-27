import { createMMKV } from 'react-native-mmkv';

import { createPersistentStore } from '@/services/storage';

const createStore = () => createPersistentStore(createMMKV({ id: 'test' }));

describe('createPersistentStore', () => {
  it('guarda, sobrescribe y elimina sin confundir tipos', () => {
    const store = createStore();
    expect(store.getString('name')).toBeUndefined();
    store.setString('name', 'a');
    store.setString('name', 'b');
    store.setBoolean('flag', false);
    expect(store.getString('name')).toBe('b');
    expect(store.getBoolean('flag')).toBe(false);
    expect(store.getString('flag')).toBeUndefined();
    store.remove('name');
    expect(store.getString('name')).toBeUndefined();
  });

  it('avisa solo de la clave suscrita y deja de avisar al cancelar', () => {
    const store = createStore();
    const listener = jest.fn();
    const unsubscribe = store.subscribe('a', listener);

    store.setString('a', '1');
    store.setString('b', '1');
    store.remove('a');
    expect(listener).toHaveBeenCalledTimes(2);

    unsubscribe();
    store.setString('a', '2');
    expect(listener).toHaveBeenCalledTimes(2);
  });

  it('conserva los datos en la instancia de MMKV', () => {
    const mmkv = createMMKV({ id: 'shared' });
    createPersistentStore(mmkv).setString('list', 'pizza');
    expect(createPersistentStore(mmkv).getString('list')).toBe('pizza');
  });
});
