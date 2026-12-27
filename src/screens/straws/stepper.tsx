import { useEffect, useRef } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Text } from '@/components/text';
import { colors, radii, spacing, touchTarget } from '@/theme';

export interface StepperProps {
  /** Visible y, en minúsculas, parte del nombre de los botones: "Más participantes". */
  label: string;
  value: number;
  min: number;
  max: number;
  /** Aplica el cambio. Devuelve false si ya estaba en el límite. */
  onStep: (delta: 1 | -1) => boolean;
}

/** Al mantener pulsado: espera antes de repetir y ritmo de repetición, en ms. */
const repeatDelay = 400;
const repeatInterval = 110;

export function Stepper({ label, value, min, max, onStep }: StepperProps) {
  const repeat = useRef<ReturnType<typeof setInterval>>(undefined);
  const name = label.toLowerCase();

  const stop = () => clearInterval(repeat.current);
  useEffect(() => () => clearInterval(repeat.current), []);

  const startRepeating = (delta: 1 | -1) => {
    stop();
    repeat.current = setInterval(() => {
      // Al llegar al límite el botón se desactiva y puede no avisar de que se ha soltado.
      if (!onStep(delta)) stop();
    }, repeatInterval);
  };

  const renderButton = (delta: 1 | -1, disabled: boolean) => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${delta > 0 ? 'Más' : 'Menos'} ${name}`}
      accessibilityState={{ disabled }}
      disabled={disabled}
      delayLongPress={repeatDelay}
      onPress={() => onStep(delta)}
      onLongPress={() => startRepeating(delta)}
      onPressOut={stop}
      style={({ pressed }) => [
        styles.button,
        pressed && styles.pressed,
        disabled && styles.disabled,
      ]}
    >
      <View style={styles.bar} />
      {delta > 0 && <View style={[styles.bar, styles.upright]} />}
    </Pressable>
  );

  return (
    <View style={styles.root}>
      <Text variant="caption" tone="secondary" style={styles.label}>
        {label}
      </Text>
      <View style={styles.row}>
        {renderButton(-1, value <= min)}
        <Text
          variant="title"
          maxFontSizeMultiplier={1.3}
          accessibilityLabel={`${label}: ${value}`}
          accessibilityLiveRegion="polite"
          style={styles.value}
        >
          {value}
        </Text>
        {renderButton(1, value >= max)}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, gap: spacing.xs },
  label: { textAlign: 'center' },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: radii.md,
    borderCurve: 'continuous',
    backgroundColor: colors.surface,
  },
  button: {
    width: touchTarget,
    minHeight: touchTarget,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radii.md,
    borderCurve: 'continuous',
  },
  pressed: { backgroundColor: colors.surfaceRaised },
  disabled: { opacity: 0.35 },
  bar: {
    position: 'absolute',
    width: 16,
    height: 3,
    borderRadius: radii.full,
    backgroundColor: colors.text,
  },
  upright: { transform: [{ rotate: '90deg' }] },
  value: { flex: 1, textAlign: 'center', fontVariant: ['tabular-nums'] },
});
