import { useKeepAwake } from 'expo-keep-awake';
import { useRef, useState } from 'react';
import { AccessibilityInfo, StyleSheet, useWindowDimensions, View } from 'react-native';
import {
  ReduceMotion,
  useReducedMotion,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';

import { Button } from '@/components/button';
import { Screen } from '@/components/screen';
import { Text } from '@/components/text';
import {
  clampStrawsConfig,
  createStrawsRound,
  drawnStraws,
  drawStraw,
  isStrawsRoundOver,
  remainingStraws,
  strawLimits,
  type StrawOutcome,
  type StrawsConfig,
  type StrawsRound,
} from '@/core/straws';
import { modes } from '@/modes';
import { playFeedback } from '@/services/feedback';
import { colors, durations, spacing, springs } from '@/theme';

import { Board } from './board';
import { Stage, type StageResult } from './stage';
import { Stepper } from './stepper';
import { StrawGlyph } from './straw-glyph';

const mode = modes.straws;

interface Game {
  readonly config: StrawsConfig;
  readonly round: StrawsRound;
  readonly roundId: number;
  readonly lastOutcome?: StrawOutcome;
}

function describeResult(outcome: StrawOutcome, round: StrawsRound): StageResult {
  return {
    outcome,
    headline: outcome === 'safe' ? 'A salvo' : 'Te toca',
    detail: isStrawsRoundOver(round)
      ? 'Se acabó la ronda'
      : `Sigue el turno ${drawnStraws(round) + 1}`,
  };
}

interface RemainingProps {
  outcome: StrawOutcome;
  count: number;
}

function Remaining({ outcome, count }: RemainingProps) {
  const isSafe = outcome === 'safe';
  const kind = isSafe ? (count === 1 ? 'larga' : 'largas') : count === 1 ? 'corta' : 'cortas';
  return (
    <View accessible accessibilityLabel={`Quedan: ${count} ${kind}`} style={styles.remaining}>
      <StrawGlyph outcome={outcome} color={isSafe ? colors.win : colors.lose} height={48} />
      <Text variant="title">{count}</Text>
      <Text tone="secondary" style={styles.kind}>
        {kind}
      </Text>
    </View>
  );
}

export function StrawsScreen() {
  useKeepAwake();
  const reducedMotion = useReducedMotion();
  const { height: windowHeight } = useWindowDimensions();

  const [game, setGame] = useState<Game>(() => {
    const config = { participants: 6, punished: 1 };
    return { config, round: createStrawsRound(config), roundId: 0 };
  });
  /** La partida al día entre renders: dos personas pueden sacar pajita en el mismo instante. */
  const latest = useRef(game);
  const lit = useSharedValue(0);

  const update = (next: Game) => {
    latest.current = next;
    setGame(next);
  };

  const step = (key: keyof StrawsConfig, delta: 1 | -1): boolean => {
    const { config, round, roundId } = latest.current;
    // Un toque que llega justo después de sacar la primera pajita desharía la ronda.
    if (drawnStraws(round) > 0) return false;
    const next = clampStrawsConfig({ ...config, [key]: config[key] + delta });
    if (next[key] === config[key]) return false;
    playFeedback('select');
    update({ config: next, round: createStrawsRound(next), roundId });
    return true;
  };

  const restart = () => {
    const { config, roundId } = latest.current;
    lit.set(0);
    update({ config, round: createStrawsRound(config), roundId: roundId + 1 });
  };

  const draw = (index: number): StrawOutcome | undefined => {
    const current = latest.current;
    const round = drawStraw(current.round, index);
    const outcome = round.straws[index]?.outcome;
    if (round === current.round || !outcome) return undefined;

    playFeedback(outcome === 'safe' ? 'reveal' : 'lose');
    const { headline, detail } = describeResult(outcome, round);
    AccessibilityInfo.announceForAccessibility(`${headline}. ${detail}`);
    update({ ...current, round, lastOutcome: outcome });
    lit.set(0);
    lit.set(
      reducedMotion
        ? withTiming(1, { duration: durations.enter, reduceMotion: ReduceMotion.Never })
        : withSpring(1, springs.impact),
    );
    return outcome;
  };

  /** Al tirar de la siguiente, la pantalla se apaga hasta que se sepa. */
  const dim = () => {
    if (isStrawsRoundOver(latest.current.round)) return;
    lit.set(withTiming(0, { duration: durations.state, reduceMotion: ReduceMotion.Never }));
  };

  const { config, round, roundId, lastOutcome } = game;
  const drawn = drawnStraws(round);
  const isOver = isStrawsRoundOver(round);
  const remaining = remainingStraws(round);
  const { minParticipants, maxParticipants, minPunished } = strawLimits;

  return (
    <Screen
      title={mode.title}
      accent={mode.accent}
      headerRight={
        drawn > 0 && !isOver ? (
          <Button label="Reiniciar" variant="ghost" onPress={restart} />
        ) : undefined
      }
    >
      <View style={styles.content}>
        <Stage
          turn={Math.min(drawn + 1, config.participants)}
          participants={config.participants}
          result={lastOutcome && describeResult(lastOutcome, round)}
          lit={lit}
          // Un cuarto de pantalla: legible a un metro y deja sitio a 30 pajitas.
          height={Math.min(210, Math.max(116, windowHeight * 0.24))}
        />
        <Board round={round} roundId={roundId} isOver={isOver} onGrab={dim} onDraw={draw} />
        <View style={styles.panel}>
          {drawn === 0 ? (
            <View style={styles.row}>
              <Stepper
                label="Participantes"
                value={config.participants}
                min={minParticipants}
                max={maxParticipants}
                onStep={(delta) => step('participants', delta)}
              />
              <Stepper
                label="Castigados"
                value={config.punished}
                min={minPunished}
                max={config.participants - 1}
                onStep={(delta) => step('punished', delta)}
              />
            </View>
          ) : isOver ? (
            <Button label="Otra ronda" accent={mode.accent} onPress={restart} />
          ) : (
            <View style={styles.row}>
              <Remaining outcome="safe" count={remaining.safe} />
              <Remaining outcome="punished" count={remaining.punished} />
            </View>
          )}
        </View>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { flex: 1, gap: spacing.md },
  // El mismo alto en sus tres estados: si cambiara, las pajitas se moverían bajo el dedo.
  panel: { minHeight: 76, justifyContent: 'center' },
  row: { flexDirection: 'row', gap: spacing.md },
  remaining: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  kind: { flexShrink: 1 },
});
