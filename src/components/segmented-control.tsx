import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { Text } from '@/components/text';
import { playFeedback } from '@/services/feedback';
import { colors, radii, spacing, touchTarget } from '@/theme';

export interface SegmentOption<Value extends string | number> {
  readonly value: Value;
  readonly label: string;
  /** Cuando la etiqueta visible es abreviada: "2" se lee "2 equipos". */
  readonly accessibilityLabel?: string;
}

export interface SegmentedControlProps<Value extends string | number> {
  /** Qué se está eligiendo, para lectores de pantalla. */
  accessibilityLabel: string;
  options: readonly SegmentOption<Value>[];
  value: Value;
  onChange: (value: Value) => void;
  accent?: string;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
}

/** Usa el Pressable de React Native, igual que Button. */
export function SegmentedControl<Value extends string | number>({
  accessibilityLabel,
  options,
  value,
  onChange,
  accent = colors.text,
  disabled = false,
  style,
}: SegmentedControlProps<Value>) {
  const select = (next: Value) => {
    if (next === value) return;
    playFeedback('select');
    onChange(next);
  };

  return (
    <View
      accessibilityRole="radiogroup"
      accessibilityLabel={accessibilityLabel}
      style={[styles.track, disabled && styles.disabled, style]}
    >
      {options.map((option) => {
        const selected = option.value === value;
        return (
          <Pressable
            key={option.value}
            accessibilityRole="radio"
            accessibilityLabel={option.accessibilityLabel ?? option.label}
            accessibilityState={{ checked: selected, disabled }}
            disabled={disabled}
            onPress={() => select(option.value)}
            style={({ pressed }) => [
              styles.segment,
              pressed && styles.pressed,
              selected && { backgroundColor: accent },
            ]}
          >
            <Text
              variant={selected ? 'label' : 'body'}
              tone={selected ? 'onAccent' : 'secondary'}
              // Las opciones comparten el ancho: con más escala, "Equipos" se parte a mitad de palabra.
              maxFontSizeMultiplier={1.3}
              style={styles.label}
            >
              {option.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  track: {
    flexDirection: 'row',
    gap: spacing.xs,
    padding: spacing.xs,
    borderRadius: radii.md + spacing.xs,
    borderCurve: 'continuous',
    backgroundColor: colors.surface,
  },
  disabled: { opacity: 0.45 },
  segment: {
    flex: 1,
    minHeight: touchTarget,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.sm,
    borderRadius: radii.md,
    borderCurve: 'continuous',
  },
  pressed: { backgroundColor: colors.surfaceRaised },
  label: { textAlign: 'center' },
});
