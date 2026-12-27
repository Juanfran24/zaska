import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from 'expo-audio';
import * as Haptics from 'expo-haptics';
import { Platform } from 'react-native';

import { getSetting } from './settings';

/**
 * Lo que acaba de ocurrir, no cómo suena o vibra. Las pantallas nunca llaman a
 * expo-haptics ni a expo-audio directamente.
 */
export type FeedbackEvent =
  /** Botón pulsado. */
  | 'tap'
  /** Cambio de opción en un control. */
  | 'select'
  /** Un dedo se une a la partida. */
  | 'join'
  /** El puntero cruza una división de la ruleta. */
  | 'tick'
  /** Paso de la cuenta atrás. */
  | 'countdown'
  /** Se descubre algo neutro: orden, equipos, carta a salvo. */
  | 'reveal'
  /** Hay ganador o elegido. */
  | 'win'
  /** Toca el reto o el castigo. */
  | 'lose'
  /** Se lanzan dados, moneda o ruleta. */
  | 'roll'
  /** Un dado o la moneda aterriza. */
  | 'land';

const { AndroidHaptics, ImpactFeedbackStyle, NotificationFeedbackType } = Haptics;

/** En Android los toques breves usan la háptica del sistema: impactAsync es más larga y tosca. */
function lightHaptic(android: Haptics.AndroidHaptics): () => Promise<void> {
  return () =>
    Platform.OS === 'android'
      ? Haptics.performAndroidHapticsAsync(android)
      : Haptics.selectionAsync();
}

const haptics: Record<FeedbackEvent, () => Promise<void>> = {
  tap: lightHaptic(AndroidHaptics.Virtual_Key),
  select: lightHaptic(AndroidHaptics.Clock_Tick),
  tick: lightHaptic(AndroidHaptics.Clock_Tick),
  join: () => Haptics.impactAsync(ImpactFeedbackStyle.Light),
  countdown: () => Haptics.impactAsync(ImpactFeedbackStyle.Light),
  roll: () => Haptics.impactAsync(ImpactFeedbackStyle.Light),
  reveal: () => Haptics.impactAsync(ImpactFeedbackStyle.Medium),
  land: () => Haptics.impactAsync(ImpactFeedbackStyle.Medium),
  win: () => Haptics.notificationAsync(NotificationFeedbackType.Success),
  lose: () => Haptics.notificationAsync(NotificationFeedbackType.Error),
};

type SoundEvent = Exclude<FeedbackEvent, 'tap' | 'select'>;

/** Los genera scripts/generate-sounds.mjs, con los volúmenes ya equilibrados. */
const soundSources: Record<SoundEvent, number> = {
  join: require('../../assets/sounds/join.wav'),
  tick: require('../../assets/sounds/tick.wav'),
  countdown: require('../../assets/sounds/countdown.wav'),
  roll: require('../../assets/sounds/roll.wav'),
  land: require('../../assets/sounds/land.wav'),
  reveal: require('../../assets/sounds/reveal.wav'),
  win: require('../../assets/sounds/win.wav'),
  lose: require('../../assets/sounds/lose.wav'),
};

/** Eventos que se repiten antes de que acabe el sonido anterior: rotan entre varios reproductores. */
const voiceCounts: Partial<Record<SoundEvent, number>> = { tick: 3, join: 2 };

const TICK_INTERVAL_MS = 40;

interface Voice {
  readonly player: AudioPlayer;
  /** En reposo y al principio: puede sonar sin rebobinar antes. */
  rewound: boolean;
  startedAt: number;
}

interface VoicePool {
  readonly voices: readonly Voice[];
  next: number;
}

const pools = new Map<SoundEvent, VoicePool>();
let preloading: Promise<void> | undefined;
let lastTickAt = -Infinity;

function ignoreUnavailable(): void {
  // El dispositivo puede no tener motor háptico o salida de audio: el feedback nunca
  // interrumpe la partida.
}

function rewind({ player }: Voice): void {
  // Sin la pausa, en Android rebobinar un sonido terminado lo vuelve a reproducir.
  player.pause();
  // Tolerancia cero: por defecto iOS puede dar por bueno el punto en el que ya está.
  player.seekTo(0, 0, 0).catch(ignoreUnavailable);
}

function createVoice(source: number): Voice {
  const player = createAudioPlayer(source, {
    // Copia local: en desarrollo, Metro serviría el sonido por red en cada reproducción.
    downloadFirst: true,
    // Reabrir la sesión de iOS en cada sonido lo retrasaría.
    keepAudioSessionActive: true,
    // Nadie lee el progreso; el final llega aparte.
    updateInterval: 60_000,
  });
  const voice: Voice = { player, rewound: true, startedAt: -Infinity };

  player.addListener('playbackStatusUpdate', ({ didJustFinish, duration }) => {
    // Un aviso de fin puede llegar cuando la voz ya suena otra vez.
    const isStale = performance.now() - voice.startedAt < duration * 1000;
    if (!didJustFinish || isStale) return;
    try {
      rewind(voice);
      voice.rewound = true;
    } catch {
      ignoreUnavailable();
    }
  });
  return voice;
}

function playSound(event: SoundEvent): void {
  const pool = pools.get(event);
  const voice = pool?.voices[pool.next];
  if (!pool || !voice) return;
  pool.next = (pool.next + 1) % pool.voices.length;

  try {
    if (!voice.rewound) rewind(voice);
    voice.rewound = false;
    voice.startedAt = performance.now();
    voice.player.play();
  } catch {
    ignoreUnavailable();
  }
}

function hasSound(event: FeedbackEvent): event is SoundEvent {
  return event in soundSources;
}

/** Desde un worklet: scheduleOnRN(playFeedback, 'tick'). */
export function playFeedback(event: FeedbackEvent): void {
  if (event === 'tick') {
    const now = performance.now();
    if (now - lastTickAt < TICK_INTERVAL_MS) return;
    lastTickAt = now;
  }
  if (getSetting('haptics')) haptics[event]().catch(ignoreUnavailable);
  if (hasSound(event) && getSetting('sound')) playSound(event);
}

async function loadSounds(): Promise<void> {
  // Va antes de crear ningún reproductor: sin este modo, Android pausaría la música del usuario.
  await setAudioModeAsync({
    // En iOS manda el interruptor de silencio. En Android, false callaría la app también con el
    // timbre en vibración, cuando lo normal es que un juego siga el volumen multimedia.
    playsInSilentMode: Platform.OS === 'android',
    interruptionMode: 'mixWithOthers',
    shouldPlayInBackground: false,
  });
  for (const event of Object.keys(soundSources) as SoundEvent[]) {
    const voices = Array.from({ length: voiceCounts[event] ?? 1 }, () =>
      createVoice(soundSources[event]),
    );
    pools.set(event, { voices, next: 0 });
  }
}

/** Carga los sonidos al arrancar para que el primero no llegue tarde. Si falla, la app sigue muda. */
export function preloadFeedback(): Promise<void> {
  preloading ??= loadSounds().catch(ignoreUnavailable);
  return preloading;
}
