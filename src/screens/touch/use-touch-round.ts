import { useEffect, useState } from 'react';
import { AccessibilityInfo, AppState } from 'react-native';
import { useAnimatedReaction, useReducedMotion } from 'react-native-reanimated';
import { scheduleOnRN, scheduleOnUI } from 'react-native-worklets';

import { resolveSelection, type SelectionOutcome, type SelectionRule } from '@/core/selection';
import { playFeedback } from '@/services/feedback';

import { describeOutcome } from './messages';
import {
  COUNTDOWN_STEPS,
  createRound,
  disposeRound,
  dropAllFingers,
  RESULT_HOLD_MS,
  restartRound,
  revealOutcome,
  type RoundState,
} from './round';

interface RoundSnapshot extends RoundState {
  /** Solo existe en la fase `result`. */
  readonly outcome: SelectionOutcome<number> | null;
}

/** Conecta el motor de la ronda, que vive en el hilo de UI, con React, el azar y el feedback. */
export function useTouchRound(initialRule: SelectionRule) {
  const reducedMotion = useReducedMotion();
  const [round] = useState(() => createRound(reducedMotion, initialRule));
  const [snapshot, setSnapshot] = useState<RoundSnapshot>({
    phase: 'waiting',
    rule: initialRule,
    fingers: [],
    positions: [],
    crowded: false,
    outcome: null,
  });
  const [countdownStep, setCountdownStep] = useState(0);
  const [canRestart, setCanRestart] = useState(false);
  const { outcome } = snapshot;
  // Sueltos: una reacción se suscribe a todo lo que captura, y `round` trae la posición de cada dedo.
  const { state, countdown } = round;

  const handleTransition = (next: RoundState, joined: boolean) => {
    if (joined) playFeedback('join');
    setCountdownStep(0);
    setCanRestart(false);
    setSnapshot({
      ...next,
      outcome: next.phase === 'result' ? resolveSelection(next.rule, next.fingers) : null,
    });
  };

  const handleCountdownStep = (step: number) => {
    playFeedback('countdown');
    setCountdownStep(step);
  };

  useAnimatedReaction(
    () => state.get(),
    (next, previous) => {
      if (previous === null || next === previous) return;
      const joined =
        next.phase !== 'result' &&
        next.fingers.some(
          (finger) => previous.phase === 'result' || !previous.fingers.includes(finger),
        );
      scheduleOnRN(handleTransition, next, joined);
    },
  );

  useAnimatedReaction(
    () =>
      state.get().phase === 'countdown'
        ? Math.min(COUNTDOWN_STEPS - 1, Math.floor(countdown.get() * COUNTDOWN_STEPS))
        : null,
    (step, previous) => {
      if (step !== null && step !== previous) scheduleOnRN(handleCountdownStep, step);
    },
  );

  useEffect(() => {
    if (!outcome) return;
    scheduleOnUI(revealOutcome, round, outcome);
    playFeedback(outcome.kind === 'winner' ? 'win' : 'reveal');
    AccessibilityInfo.announceForAccessibility(describeOutcome(outcome));
    const timer = setTimeout(() => setCanRestart(true), RESULT_HOLD_MS);
    return () => clearTimeout(timer);
  }, [round, outcome]);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (status) => {
      if (status !== 'active') scheduleOnUI(dropAllFingers, round);
    });
    return () => {
      subscription.remove();
      disposeRound(round);
    };
  }, [round]);

  /** Empieza otra ronda con los dedos que sigan apoyados. */
  const restart = (rule: SelectionRule) => scheduleOnUI(restartRound, round, rule);

  return { round, snapshot, countdownStep, canRestart, restart };
}
