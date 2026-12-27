import { useSyncExternalStore } from 'react';

import { storage, storageKeys } from './storage';

export type SettingName = 'sound' | 'haptics';

const keys: Record<SettingName, string> = {
  sound: storageKeys.soundEnabled,
  haptics: storageKeys.hapticsEnabled,
};

/** Los ajustes están activados salvo que el usuario los apague. */
export function getSetting(name: SettingName): boolean {
  return storage.getBoolean(keys[name]) ?? true;
}

export function setSetting(name: SettingName, enabled: boolean): void {
  storage.setBoolean(keys[name], enabled);
}

export function useSetting(name: SettingName): boolean {
  return useSyncExternalStore(
    (listener) => storage.subscribe(keys[name], listener),
    () => getSetting(name),
  );
}
