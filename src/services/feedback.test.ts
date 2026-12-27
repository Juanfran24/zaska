import type { AudioStatus } from 'expo-audio';
import type * as HapticsModule from 'expo-haptics';
import type * as ReactNative from 'react-native';

import type * as FeedbackModule from '@/services/feedback';
import type * as SettingsModule from '@/services/settings';

type StatusListener = (status: Pick<AudioStatus, 'didJustFinish' | 'duration'>) => void;

interface FakePlayer {
  source: number;
  calls: string[];
  finish: () => void;
}

const DURATION_MS = 30;
const mockPlayers: FakePlayer[] = [];
const mockSetAudioMode = jest.fn<Promise<void>, [object]>();
let mockPlay: () => void = () => {};

jest.mock('expo-haptics', () => ({
  ...jest.requireActual<typeof HapticsModule>('expo-haptics'),
  notificationAsync: jest.fn().mockResolvedValue(undefined),
  impactAsync: jest.fn().mockResolvedValue(undefined),
  selectionAsync: jest.fn().mockResolvedValue(undefined),
}));

jest.mock('expo-audio', () => ({
  setAudioModeAsync: (mode: object) => mockSetAudioMode(mode),
  createAudioPlayer: (source: number) => {
    const calls: string[] = [];
    let listener: StatusListener = () => {};
    mockPlayers.push({
      source,
      calls,
      finish: () => listener({ didJustFinish: true, duration: DURATION_MS / 1000 }),
    });
    return {
      play: () => {
        calls.push('play');
        mockPlay();
      },
      pause: () => calls.push('pause'),
      seekTo: (seconds: number) => {
        calls.push(`seek ${seconds}`);
        return Promise.resolve();
      },
      addListener: (_event: string, next: StatusListener) => {
        listener = next;
      },
    };
  },
}));

/** Cada prueba estrena el servicio: guarda en el módulo los reproductores y el último tick. */
function loadService() {
  jest.resetModules();
  const Haptics = jest.requireMock<typeof HapticsModule>('expo-haptics');
  const { playFeedback, preloadFeedback } =
    jest.requireActual<typeof FeedbackModule>('@/services/feedback');
  const { setSetting } = jest.requireActual<typeof SettingsModule>('@/services/settings');
  return { Haptics: jest.mocked(Haptics), playFeedback, preloadFeedback, setSetting };
}

const played = () => mockPlayers.filter(({ calls }) => calls.includes('play'));

beforeEach(() => {
  jest.useFakeTimers();
  mockPlayers.length = 0;
  mockSetAudioMode.mockReset().mockResolvedValue();
  mockPlay = () => {};
});

afterEach(() => {
  jest.restoreAllMocks();
  jest.useRealTimers();
});

describe('háptica', () => {
  it('distingue ganar de perder', () => {
    const { Haptics, playFeedback } = loadService();
    playFeedback('win');
    playFeedback('lose');
    expect(Haptics.notificationAsync.mock.calls).toEqual([['success'], ['error']]);
  });

  it('respeta el ajuste de vibración sin callar el sonido', async () => {
    const { Haptics, playFeedback, preloadFeedback, setSetting } = loadService();
    await preloadFeedback();
    setSetting('haptics', false);
    playFeedback('win');
    expect(Haptics.notificationAsync).not.toHaveBeenCalled();
    expect(played()).toHaveLength(1);
  });

  it('no propaga el fallo de un dispositivo sin motor háptico', async () => {
    const { Haptics, playFeedback } = loadService();
    Haptics.notificationAsync.mockRejectedValue(new Error('sin motor'));
    expect(() => playFeedback('win')).not.toThrow();
    await Promise.resolve();
  });
});

describe('sonido', () => {
  it.each([
    // El interruptor de silencio de iOS calla los juegos.
    { os: 'ios', playsInSilentMode: false },
    // El timbre de Android, en silencio o vibración, no afecta al volumen multimedia.
    { os: 'android', playsInSilentMode: true },
  ] as const)(
    'en $os se mezcla con la música y sigue su convención de silencio',
    async (expected) => {
      const { preloadFeedback } = loadService();
      const { Platform } = jest.requireActual<typeof ReactNative>('react-native');
      jest.replaceProperty(Platform, 'OS', expected.os);
      await Promise.all([preloadFeedback(), preloadFeedback()]);
      expect(mockSetAudioMode).toHaveBeenCalledTimes(1);
      expect(mockSetAudioMode).toHaveBeenCalledWith(
        expect.objectContaining({
          playsInSilentMode: expected.playsInSilentMode,
          interruptionMode: 'mixWithOthers',
        }),
      );
    },
  );

  it('respeta el ajuste de sonido sin quitar la vibración', async () => {
    const { Haptics, playFeedback, preloadFeedback, setSetting } = loadService();
    await preloadFeedback();
    setSetting('sound', false);
    playFeedback('win');
    expect(played()).toHaveLength(0);
    expect(Haptics.notificationAsync).toHaveBeenCalledTimes(1);
  });

  it('no suena al tocar controles', async () => {
    const { playFeedback, preloadFeedback } = loadService();
    await preloadFeedback();
    playFeedback('tap');
    playFeedback('select');
    expect(played()).toHaveLength(0);
  });

  it('rebobina al terminar para que la siguiente vez arranque sin esperar', async () => {
    const { playFeedback, preloadFeedback } = loadService();
    await preloadFeedback();
    playFeedback('win');
    jest.advanceTimersByTime(DURATION_MS);
    const [player] = played();
    player?.finish();
    playFeedback('win');
    expect(player?.calls).toEqual(['play', 'pause', 'seek 0', 'play']);
  });

  it('reinicia un sonido que aún no ha terminado', async () => {
    const { playFeedback, preloadFeedback } = loadService();
    await preloadFeedback();
    playFeedback('win');
    playFeedback('win');
    expect(played()[0]?.calls).toEqual(['play', 'pause', 'seek 0', 'play']);
  });

  it('un aviso de fin atrasado no corta la nueva reproducción', async () => {
    const { playFeedback, preloadFeedback } = loadService();
    await preloadFeedback();
    playFeedback('win');
    playFeedback('win');
    const [player] = played();
    player?.finish();
    expect(player?.calls.at(-1)).toBe('play');
  });

  it('no interrumpe la partida si falla la carga o la reproducción', async () => {
    mockSetAudioMode.mockRejectedValue(new Error('sin audio'));
    const silent = loadService();
    await expect(silent.preloadFeedback()).resolves.toBeUndefined();
    expect(() => silent.playFeedback('win')).not.toThrow();
    expect(mockPlayers).toHaveLength(0);

    mockSetAudioMode.mockResolvedValue();
    mockPlay = () => {
      throw new Error('reproductor liberado');
    };
    const broken = loadService();
    await broken.preloadFeedback();
    expect(() => broken.playFeedback('win')).not.toThrow();
  });
});

describe('tick', () => {
  it('se limita a uno cada 40 ms, sin acumular los que sobran', async () => {
    const { Haptics, playFeedback, preloadFeedback } = loadService();
    await preloadFeedback();
    for (let elapsed = 0; elapsed < 120; elapsed += 10) {
      playFeedback('tick');
      jest.advanceTimersByTime(10);
    }
    expect(Haptics.selectionAsync).toHaveBeenCalledTimes(3);
    // Cada uno en un reproductor distinto: ninguno corta al anterior.
    expect(played().map(({ calls }) => calls)).toEqual([['play'], ['play'], ['play']]);
  });
});
