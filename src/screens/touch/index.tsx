import { useKeepAwake } from 'expo-keep-awake';
import { useState } from 'react';
import { StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import {
  GestureDetector,
  GestureStateManager,
  useManualGesture,
} from 'react-native-gesture-handler';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from '@/components/button';
import { Screen, screenHeaderHeight } from '@/components/screen';
import { SegmentedControl, type SegmentOption } from '@/components/segmented-control';
import { Text } from '@/components/text';
import { minimumParticipants, type SelectionRule, type TeamCount } from '@/core/selection';
import { modes } from '@/modes';
import { colors, radii, spacing } from '@/theme';

import { ArenaCanvas, type ArenaSize } from './arena-canvas';
import { crowdedMessage, describeOutcome, missingFingersMessage } from './messages';
import { COUNTDOWN_STEPS, touchesCancel, touchesDown, touchesEnd, touchesMove } from './round';
import { useTouchRound } from './use-touch-round';

const mode = modes.touch;

const ruleOptions: readonly SegmentOption<SelectionRule['kind']>[] = [
  { value: 'winner', label: '1 ganador' },
  { value: 'teams', label: 'Equipos' },
  { value: 'order', label: 'Orden' },
];

const teamOptions: readonly SegmentOption<TeamCount>[] = [
  { value: 2, label: '2', accessibilityLabel: '2 equipos' },
  { value: 3, label: '3', accessibilityLabel: '3 equipos' },
  { value: 4, label: '4', accessibilityLabel: '4 equipos' },
];

/** Alto de "Otra vez" con su marco, para que las etiquetas del resultado no queden debajo. */
const footerHeight = 64;

const initialRule: SelectionRule = { kind: 'winner' };

export function TouchScreen() {
  useKeepAwake();
  const insets = useSafeAreaInsets();
  const [rule, setRule] = useState<SelectionRule>(initialRule);
  const [teamCount, setTeamCount] = useState<TeamCount>(2);
  const [size, setSize] = useState<ArenaSize>({ width: 0, height: 0 });
  const { round, snapshot, countdownStep, canRestart, restart } = useTouchRound(initialRule);
  const { phase, fingers, positions, crowded, outcome } = snapshot;
  const locked = phase === 'countdown';

  const changeRule = (next: SelectionRule) => {
    setRule(next);
    restart(next);
  };

  const selectKind = (kind: SelectionRule['kind']) =>
    changeRule(kind === 'teams' ? { kind, teams: teamCount } : { kind });

  const selectTeamCount = (teams: TeamCount) => {
    setTeamCount(teams);
    changeRule({ kind: 'teams', teams });
  };

  // Nunca se activa: así no cancela los toques de los botones que haya alrededor.
  const gesture = useManualGesture({
    onTouchesDown: (event) => {
      'worklet';
      touchesDown(round, event.allTouches);
    },
    onTouchesMove: (event) => {
      'worklet';
      touchesMove(round, event.changedTouches);
    },
    onTouchesUp: (event) => {
      'worklet';
      touchesEnd(round, event.changedTouches);
      // Sin dedos no queda nada que seguir: se cierra para que el próximo toque empiece limpio.
      if (event.numberOfTouches === 0) GestureStateManager.fail(event.handlerTag);
    },
    onTouchesCancel: (event) => {
      'worklet';
      touchesCancel(round, event.changedTouches);
    },
  });

  const handleLayout = ({ nativeEvent }: LayoutChangeEvent) => {
    const { width, height } = nativeEvent.layout;
    setSize({ width, height });
  };

  const missing = missingFingersMessage(Math.max(1, minimumParticipants(rule) - fingers.length));
  const showsNumber = phase === 'countdown' && round.reducedMotion;
  const footerBottom = insets.bottom + spacing.lg;

  return (
    <Screen title={mode.title} accent={mode.accent} layout="bleed">
      <View
        style={[
          styles.controls,
          {
            paddingTop: insets.top + screenHeaderHeight + spacing.sm,
            paddingLeft: insets.left + spacing.lg,
            paddingRight: insets.right + spacing.lg,
          },
        ]}
      >
        <SegmentedControl
          accessibilityLabel="Qué se decide"
          options={ruleOptions}
          value={rule.kind}
          onChange={selectKind}
          accent={mode.accent}
          disabled={locked}
        />
        {rule.kind === 'teams' ? (
          <SegmentedControl
            accessibilityLabel="Número de equipos"
            options={teamOptions}
            value={teamCount}
            onChange={selectTeamCount}
            accent={mode.accent}
            disabled={locked}
          />
        ) : null}
      </View>

      <View style={styles.arena} onLayout={handleLayout}>
        {phase === 'waiting' && fingers.length === 0 ? (
          <View style={styles.invitation} accessibilityLiveRegion="polite">
            <Text variant="display" style={styles.centered}>
              {missing}
            </Text>
            <Text tone={crowded ? 'primary' : 'secondary'} style={styles.centered}>
              {crowded ? crowdedMessage : 'Un dedo por persona, sin levantarlo.'}
            </Text>
          </View>
        ) : null}

        <GestureDetector gesture={gesture}>
          <View
            style={styles.touchArea}
            collapsable={false}
            accessible
            accessibilityLabel={outcome ? describeOutcome(outcome) : 'Zona de juego'}
          >
            <ArenaCanvas
              round={round}
              size={size}
              badgeAreaHeight={size.height - footerBottom - footerHeight}
              outcome={outcome}
              fingers={fingers}
              positions={positions}
            />
          </View>
        </GestureDetector>

        {outcome ? (
          // Hasta que se arma, un dedo que cae aquí llega a la zona de juego, que también lo ignora.
          <View
            style={[
              styles.footer,
              {
                left: insets.left + spacing.lg,
                right: insets.right + spacing.lg,
                bottom: footerBottom,
              },
              !canRestart && styles.untouchable,
            ]}
          >
            <Button
              label="Otra vez"
              accent={mode.accent}
              disabled={!canRestart}
              onPress={() => restart(rule)}
            />
          </View>
        ) : null}
        {!outcome && fingers.length > 0 ? (
          <View
            style={[styles.footer, styles.status, styles.untouchable, { bottom: footerBottom }]}
            accessibilityLiveRegion="polite"
          >
            <Text variant={showsNumber ? 'hero' : 'title'} style={styles.centered}>
              {phase === 'waiting' ? missing : null}
              {phase === 'settling' ? '¿Estamos todos?' : null}
              {phase === 'countdown' && !showsNumber ? 'Que nadie se mueva' : null}
              {showsNumber ? COUNTDOWN_STEPS - countdownStep : null}
            </Text>
          </View>
        ) : null}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  controls: { gap: spacing.sm, paddingBottom: spacing.sm },
  arena: { flex: 1, overflow: 'hidden' },
  touchArea: { ...StyleSheet.absoluteFill },
  invitation: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
    pointerEvents: 'none',
  },
  centered: { textAlign: 'center' },
  footer: {
    position: 'absolute',
    // Separa el botón y el estado de anillos y bloques que pueden ser del mismo color.
    padding: spacing.xs,
    borderRadius: radii.md + spacing.xs,
    borderCurve: 'continuous',
    backgroundColor: colors.background,
  },
  // Abraza su texto para no tapar los anillos de los lados.
  status: { alignSelf: 'center', maxWidth: '90%', paddingHorizontal: spacing.md },
  untouchable: { pointerEvents: 'none' },
});
