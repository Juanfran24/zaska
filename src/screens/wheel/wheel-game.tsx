import { router } from 'expo-router';
import { useEffect, useMemo, useReducer } from 'react';
import { AccessibilityInfo, Pressable, StyleSheet, View } from 'react-native';

import { Button } from '@/components/button';
import { Screen } from '@/components/screen';
import { Text } from '@/components/text';
import { useNavigateOnce } from '@/components/use-navigate-once';
import { modes } from '@/modes';
import { playFeedback } from '@/services/feedback';
import type { WheelList } from '@/services/wheel-lists';
import { colors, radii, spacing } from '@/theme';

import { createWheelGame, wheelGameReducer, type WheelGameState } from './game-state';
import { wheelSliceColors } from './wheel-disc';
import { WheelResult } from './wheel-result';
import { WheelStage } from './wheel-stage';

const mode = modes.wheel;

function hintFor(state: WheelGameState): string {
  if (state.phase === 'spinning') return 'Toca el disco para frenarlo.';
  if (state.phase === 'last') return 'Ya no hay nada que sortear.';
  if (state.phase === 'result') return '';
  switch (state.reason) {
    case 'ready':
      return 'Lanza el disco con el dedo o usa el botón.';
    case 'too-weak':
      return 'Más fuerte. Ese giro no cuenta.';
    case 'braked':
      return 'Frenaste. Ese giro no cuenta.';
  }
}

export interface WheelGameProps {
  /** Una partida pertenece a una lista: monta otra con key distinta al cambiarla. */
  list: WheelList;
}

export function WheelGame({ list }: WheelGameProps) {
  const [state, dispatch] = useReducer(wheelGameReducer, list.options, createWheelGame);
  const navigateOnce = useNavigateOnce();
  const { all, entries, phase } = state;
  const labels = useMemo(() => entries.map(({ text }) => text), [entries]);
  const winner = state.phase === 'result' || state.phase === 'last' ? state.winner : null;
  const winnerColor = winner && wheelSliceColors(entries.length)[entries.indexOf(winner)];
  const isSpinning = phase === 'spinning';
  const isLast = phase === 'last';
  const countLabel =
    entries.length === all.length
      ? `${all.length} opciones`
      : `${entries.length} de ${all.length} opciones`;

  useEffect(() => {
    if (!winner) return;
    playFeedback('win');
    AccessibilityInfo.announceForAccessibility(
      isLast ? `Solo queda ${winner.text}` : `Sale ${winner.text}`,
    );
  }, [winner, isLast]);

  const handleSpin = () => {
    playFeedback('roll');
    dispatch({ type: 'spin' });
  };

  const continueWithoutWinner = (spin: (count: number) => void) => {
    dispatch({ type: 'removeWinner' });
    if (entries.length > 2) spin(entries.length - 1);
  };

  const restore = () => dispatch({ type: 'restore' });

  return (
    <Screen
      title={mode.title}
      accent={mode.accent}
      headerRight={
        entries.length < all.length && !isLast ? (
          <Button
            label="Restaurar"
            variant="ghost"
            disabled={isSpinning}
            accessibilityHint="Devuelve al disco las opciones quitadas"
            onPress={restore}
          />
        ) : null
      }
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Lista: ${list.name}, ${countLabel}`}
        accessibilityHint="Cambia de lista o crea la tuya"
        accessibilityState={{ disabled: isSpinning }}
        disabled={isSpinning}
        onPress={() =>
          navigateOnce(() => {
            playFeedback('tap');
            router.push('/wheel-lists');
          })
        }
        style={({ pressed }) => [
          styles.listButton,
          pressed && styles.listButtonPressed,
          isSpinning && styles.disabled,
        ]}
      >
        <View style={styles.listName}>
          <Text variant="label" numberOfLines={2}>
            {list.name}
          </Text>
          <Text variant="caption" tone="secondary">
            {countLabel}
          </Text>
        </View>
        <Text variant="label" style={{ color: mode.accent }}>
          Cambiar
        </Text>
      </Pressable>

      <WheelStage
        labels={labels}
        accessibilityLabel={`Ruleta con ${countLabel}: ${labels.join('; ')}`}
        onSpin={handleSpin}
        onStop={(slice) => dispatch({ type: 'stop', slice })}
        onInterrupt={(reason) => dispatch({ type: 'interrupt', reason })}
        renderControls={(spin) => (
          <View style={styles.controls}>
            <View style={styles.slot}>
              {phase === 'result' ? (
                <Button
                  label="Quitar y seguir"
                  variant="secondary"
                  feedback={null}
                  accessibilityHint="Saca del disco la opción elegida y vuelve a girar"
                  onPress={() => continueWithoutWinner(spin)}
                />
              ) : (
                <Text tone="secondary" accessibilityLiveRegion="polite" style={styles.hint}>
                  {hintFor(state)}
                </Text>
              )}
            </View>
            {isLast ? (
              <Button label="Restaurar todas" accent={mode.accent} onPress={restore} />
            ) : (
              <Button
                label="Girar"
                accent={mode.accent}
                feedback={null}
                disabled={isSpinning}
                onPress={() => spin(entries.length)}
              />
            )}
          </View>
        )}
      >
        {winner && winnerColor && (
          <WheelResult
            key={winner.id}
            caption={isLast ? 'Solo queda' : 'Sale'}
            text={winner.text}
            color={winnerColor}
          />
        )}
      </WheelStage>
    </Screen>
  );
}

const styles = StyleSheet.create({
  listButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    marginBottom: spacing.md,
    borderRadius: radii.md,
    borderCurve: 'continuous',
    backgroundColor: colors.surface,
  },
  listButtonPressed: { backgroundColor: colors.surfaceRaised },
  disabled: { opacity: 0.45 },
  listName: { flex: 1 },
  controls: { gap: spacing.md, paddingTop: spacing.md },
  // Reserva el alto del botón: el disco no cambia de tamaño al salir el resultado.
  slot: { minHeight: 56, justifyContent: 'center' },
  hint: { textAlign: 'center' },
});
