import { getSetting, setSetting } from '@/services/settings';

describe('ajustes', () => {
  it('arrancan activados y recuerdan el cambio sin afectar al otro', () => {
    expect(getSetting('sound')).toBe(true);
    setSetting('sound', false);
    expect(getSetting('sound')).toBe(false);
    expect(getSetting('haptics')).toBe(true);
  });
});
