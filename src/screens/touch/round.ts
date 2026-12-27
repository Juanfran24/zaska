import type { TouchData } from 'react-native-gesture-handler';
import {
  cancelAnimation,
  Easing,
  makeMutable,
  ReduceMotion,
  withDelay,
  withRepeat,
  withSpring,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';

import { minimumParticipants, type SelectionOutcome, type SelectionRule } from '@/core/selection';
import { durations, easings, springs } from '@/theme';

import type { Point } from './badge-placement';

/**
 * Motor de la ronda: qué dedos hay y en qué fase está. Vive entero en el hilo de UI, el
 * mismo en el que llegan los toques, para que un dedo que se levanta justo al acabar la
 * cuenta atrás quede dentro o fuera, pero nunca a medias. JavaScript solo interviene para
 * sortear entre la lista cerrada que se le entrega.
 *
 * waiting ──(hay suficientes)──▶ settling ──(1 s)──▶ countdown ──(1,5 s)──▶ result
 *    ▲                              │ ▲                  │                    │
 *    └──────(faltan dedos)──────────┴─┴─(entra o sale)───┘    (toque nuevo u "Otra vez")
 */
export type RoundPhase = 'waiting' | 'settling' | 'countdown' | 'result';

/** Se sustituye en cada transición y nunca por frame: es lo que cruza a JavaScript. */
export interface RoundState {
  readonly phase: RoundPhase;
  readonly rule: SelectionRule;
  /** Huecos de los dedos apoyados. En `result`, los de quienes entraron en el sorteo. */
  readonly fingers: readonly number[];
  /** Dónde quedó cada uno de `fingers` al cerrar la ronda. Vacío fuera de `result`. */
  readonly positions: readonly Point[];
  /** El sistema acaba de cancelar los toques de un grupo grande. */
  readonly crowded: boolean;
}

export interface FingerSlot {
  /** `touch.id` del dedo que ocupa el hueco, o `NO_TOUCH`. */
  readonly touchId: SharedValue<number>;
  readonly x: SharedValue<number>;
  readonly y: SharedValue<number>;
  /** 0 ausente, 1 presente. */
  readonly presence: SharedValue<number>;
  /** 0 a 1: aparición de su marca en el resultado. */
  readonly pop: SharedValue<number>;
}

export interface Round {
  readonly reducedMotion: boolean;
  readonly state: SharedValue<RoundState>;
  readonly slots: readonly FingerSlot[];
  readonly settle: SharedValue<number>;
  /** 0 a 1, lineal. */
  readonly countdown: SharedValue<number>;
  readonly pulse: SharedValue<number>;
  /** Cuánto se apagan los anillos al resolver. */
  readonly dim: SharedValue<number>;
  /** 0 a 1: expansión del bloque de color del ganador. */
  readonly flood: SharedValue<number>;
  readonly resolvedAt: SharedValue<number>;
}

export const MAX_FINGERS = 10;
export const COUNTDOWN_STEPS = 3;

const NO_TOUCH = -1;
const SETTLE_MS = 1000;
const COUNTDOWN_MS = 1500;
/** Tras resolver se ignoran los toques nuevos: un dedo que llega tarde no borra el resultado. */
export const RESULT_HOLD_MS = 1000;
/**
 * El iPhone sigue 5 toques y con el sexto los cancela todos. En Android una cancelación
 * también puede venir de un gesto del sistema, y no se distinguen.
 */
const CROWD_FINGERS = 5;
const PULSE_MS = 900;
const ORDER_STAGGER_MS = 70;
/** Quien no gana se queda apagado, pero localizable. */
const LOSER_DIM = 0.8;

/**
 * Con reducir movimiento, Reanimated salta al final de las animaciones. Aquí miden tiempos
 * de juego o son fundidos, que se mantienen; lo que se mueve lo retira cada componente.
 */
const always = ReduceMotion.Never;

export function createRound(reducedMotion: boolean, rule: SelectionRule): Round {
  const createSlot = (): FingerSlot => ({
    touchId: makeMutable(NO_TOUCH),
    x: makeMutable(0),
    y: makeMutable(0),
    presence: makeMutable(0),
    pop: makeMutable(0),
  });
  return {
    reducedMotion,
    state: makeMutable<RoundState>({
      phase: 'waiting',
      rule,
      fingers: [],
      positions: [],
      crowded: false,
    }),
    slots: Array.from({ length: MAX_FINGERS }, createSlot),
    settle: makeMutable(0),
    countdown: makeMutable(0),
    pulse: makeMutable(0),
    dim: makeMutable(0),
    flood: makeMutable(0),
    resolvedAt: makeMutable(0),
  };
}

export function disposeRound(round: Round): void {
  for (const value of [round.settle, round.countdown, round.pulse, round.dim, round.flood]) {
    cancelAnimation(value);
  }
  for (const slot of round.slots) {
    cancelAnimation(slot.presence);
    cancelAnimation(slot.pop);
  }
}

function stopTimers(round: Round): void {
  'worklet';
  cancelAnimation(round.settle);
  cancelAnimation(round.countdown);
  round.settle.set(0);
  round.countdown.set(0);
}

function setPulsing(round: Round, pulsing: boolean): void {
  'worklet';
  cancelAnimation(round.pulse);
  round.pulse.set(0);
  if (!pulsing || round.reducedMotion) return;
  round.pulse.set(
    withRepeat(
      withTiming(1, { duration: PULSE_MS, easing: easings.inOut, reduceMotion: always }),
      -1,
      true,
      undefined,
      always,
    ),
  );
}

function pressedSlots(round: Round): number[] {
  'worklet';
  const pressed: number[] = [];
  round.slots.forEach((slot, index) => {
    if (slot.touchId.get() !== NO_TOUCH) pressed.push(index);
  });
  return pressed;
}

function closeRound(round: Round): void {
  'worklet';
  const { rule, fingers } = round.state.get();
  round.resolvedAt.set(Date.now());
  const positions = fingers.map((index) => ({
    x: round.slots[index]?.x.get() ?? 0,
    y: round.slots[index]?.y.get() ?? 0,
  }));
  round.state.set({ phase: 'result', rule, fingers, positions, crowded: false });
}

function startCountdown(round: Round): void {
  'worklet';
  const { rule, fingers } = round.state.get();
  round.state.set({ phase: 'countdown', rule, fingers, positions: [], crowded: false });
  round.countdown.set(
    withTiming(
      1,
      { duration: COUNTDOWN_MS, easing: Easing.linear, reduceMotion: always },
      (finished) => {
        'worklet';
        if (finished) closeRound(round);
      },
    ),
  );
}

/** Alguien entra, sale o cambia la regla: la espera empieza de cero. */
function regroup(round: Round, rule: SelectionRule, crowded = false): void {
  'worklet';
  const fingers = pressedSlots(round);
  const before = round.state.get();
  const hasFingers = fingers.length > 0;
  if (before.phase === 'result' || before.fingers.length > 0 !== hasFingers) {
    setPulsing(round, hasFingers);
  }

  stopTimers(round);
  const enough = fingers.length >= minimumParticipants(rule);
  round.state.set({
    phase: enough ? 'settling' : 'waiting',
    rule,
    fingers,
    positions: [],
    crowded,
  });
  if (!enough) return;
  round.settle.set(
    withTiming(
      1,
      { duration: SETTLE_MS, easing: Easing.linear, reduceMotion: always },
      (finished) => {
        'worklet';
        if (finished) startCountdown(round);
      },
    ),
  );
}

function findSlot(round: Round, touchId: number): FingerSlot | undefined {
  'worklet';
  return round.slots.find((slot) => slot.touchId.get() === touchId);
}

/** Devuelve si el dedo ha entrado en la partida; con los huecos llenos, se queda fuera. */
function claimSlot(round: Round, touch: TouchData): boolean {
  'worklet';
  const slot = findSlot(round, NO_TOUCH);
  if (!slot) return false;
  slot.touchId.set(touch.id);
  slot.x.set(touch.x);
  slot.y.set(touch.y);
  slot.presence.set(
    round.reducedMotion
      ? withTiming(1, { duration: durations.state, reduceMotion: always })
      : withSpring(1, { ...springs.settle, reduceMotion: always }),
  );
  return true;
}

/** En `result` el anillo se queda donde estaba; en las demás fases se desvanece. */
function releaseSlot(round: Round, slot: FingerSlot): void {
  'worklet';
  slot.touchId.set(NO_TOUCH);
  if (round.state.get().phase === 'result') return;
  slot.presence.set(
    withTiming(0, { duration: durations.state, easing: easings.out, reduceMotion: always }),
  );
}

/** Borra el resultado y conserva los dedos que siguen apoyados. */
function clearResult(round: Round): void {
  'worklet';
  cancelAnimation(round.dim);
  cancelAnimation(round.flood);
  round.dim.set(0);
  round.flood.set(0);
  for (const slot of round.slots) {
    cancelAnimation(slot.pop);
    slot.pop.set(0);
    if (slot.touchId.get() === NO_TOUCH) slot.presence.set(0);
  }
}

export function touchesDown(round: Round, touches: readonly TouchData[]): void {
  'worklet';
  const { phase, rule } = round.state.get();
  if (phase === 'result') {
    if (Date.now() - round.resolvedAt.get() < RESULT_HOLD_MS) return;
    clearResult(round);
  }
  let changed = phase === 'result';
  // `touches` trae todos los dedos apoyados: un hueco que no esté ahí perdió su aviso de salida.
  for (const slot of round.slots) {
    const id = slot.touchId.get();
    if (id !== NO_TOUCH && !touches.some((touch) => touch.id === id)) {
      releaseSlot(round, slot);
      if (phase === 'result') slot.presence.set(0);
      changed = true;
    }
  }
  for (const touch of touches) {
    if (!findSlot(round, touch.id) && claimSlot(round, touch)) changed = true;
  }
  if (changed) regroup(round, rule);
}

export function touchesMove(round: Round, touches: readonly TouchData[]): void {
  'worklet';
  const { phase, rule } = round.state.get();
  // El resultado no sigue a los dedos: sus etiquetas se colocaron para estas posiciones.
  if (phase === 'result') return;
  let changed = false;
  for (const touch of touches) {
    const slot = findSlot(round, touch.id);
    if (slot) {
      slot.x.set(touch.x);
      slot.y.set(touch.y);
    } else if (claimSlot(round, touch)) {
      // Llegó durante el resultado, o con los huecos llenos, y sigue apoyado.
      changed = true;
    }
  }
  if (changed) regroup(round, rule);
}

export function touchesEnd(round: Round, touches: readonly TouchData[]): void {
  'worklet';
  const { phase, rule } = round.state.get();
  let changed = false;
  for (const touch of touches) {
    const slot = findSlot(round, touch.id);
    if (!slot) continue;
    releaseSlot(round, slot);
    changed = true;
  }
  if (changed && phase !== 'result') regroup(round, rule);
}

/** El sistema se queda con el gesto: todos los dedos salen a la vez. */
export function touchesCancel(round: Round, touches: readonly TouchData[]): void {
  'worklet';
  const { phase, rule, fingers } = round.state.get();
  if (phase === 'result') {
    touchesEnd(round, touches);
    return;
  }
  for (const touch of touches) {
    const slot = findSlot(round, touch.id);
    if (slot) releaseSlot(round, slot);
  }
  regroup(round, rule, fingers.length >= CROWD_FINGERS);
}

/** La app pierde el foco: los avisos de salida pueden no llegar nunca. */
export function dropAllFingers(round: Round): void {
  'worklet';
  const { phase, rule } = round.state.get();
  for (const slot of round.slots) {
    if (slot.touchId.get() !== NO_TOUCH) releaseSlot(round, slot);
  }
  if (phase !== 'result') regroup(round, rule);
}

export function restartRound(round: Round, rule: SelectionRule): void {
  'worklet';
  if (round.state.get().phase === 'result') clearResult(round);
  regroup(round, rule);
}

/** El zas. Se llama con el resultado ya montado en el lienzo, para que todo entre a la vez. */
export function revealOutcome(round: Round, outcome: SelectionOutcome<number>): void {
  'worklet';
  if (round.state.get().phase !== 'result') return;
  const { reducedMotion, slots } = round;
  const pop = (index: number, delay: number) => {
    const animation = reducedMotion
      ? withTiming(1, { duration: durations.enter, reduceMotion: always })
      : withSpring(1, { ...springs.impact, reduceMotion: always });
    slots[index]?.pop.set(delay > 0 ? withDelay(delay, animation, always) : animation);
  };

  stopTimers(round);
  setPulsing(round, false);
  round.dim.set(
    withTiming(outcome.kind === 'winner' ? LOSER_DIM : 1, {
      duration: durations.state,
      easing: easings.out,
      reduceMotion: always,
    }),
  );
  switch (outcome.kind) {
    case 'winner':
      round.flood.set(
        withTiming(1, { duration: durations.impact, easing: easings.out, reduceMotion: always }),
      );
      pop(outcome.winner, 0);
      break;
    case 'teams':
      outcome.teams.forEach((team) => team.forEach((index) => pop(index, 0)));
      break;
    case 'order':
      outcome.order.forEach((index, place) =>
        pop(index, reducedMotion ? 0 : place * ORDER_STAGGER_MS),
      );
      break;
  }
}
