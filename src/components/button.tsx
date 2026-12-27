import type { ReactNode } from 'react';
import { Pressable, StyleSheet, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { useReducedMotion } from 'react-native-reanimated';

import { Text } from '@/components/text';
import { playFeedback, type FeedbackEvent } from '@/services/feedback';
import { colors, cssEasings, durations, radii, spacing, touchTarget } from '@/theme';

export interface ButtonProps {
  label: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary' | 'ghost';
  /** Relleno de la variante primary: el acento del modo. */
  accent?: string;
  icon?: ReactNode;
  disabled?: boolean;
  /** null si la acción ya emite su propio feedback. */
  feedback?: FeedbackEvent | null;
  accessibilityHint?: string;
  /** Solo para colocarlo en su contenedor. */
  style?: StyleProp<ViewStyle>;
}

/**
 * Usa el Pressable de React Native. Dentro de un GestureDetector usa el de
 * react-native-gesture-handler: al activarse un gesto se cancela el toque de este.
 */
export function Button({
  label,
  onPress,
  variant = 'primary',
  accent = colors.text,
  icon,
  disabled = false,
  feedback = 'tap',
  accessibilityHint,
  style,
}: ButtonProps) {
  const reducedMotion = useReducedMotion();

  const handlePress = () => {
    if (feedback) playFeedback(feedback);
    onPress();
  };

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={handlePress}
      style={style}
    >
      {({ pressed }) => (
        <Animated.View
          style={[
            styles.body,
            variant === 'primary' && { backgroundColor: accent },
            variant === 'secondary' && styles.secondary,
            {
              opacity: disabled ? 0.45 : pressed ? 0.8 : 1,
              transform: [{ scale: pressed && !reducedMotion ? 0.97 : 1 }],
              transitionProperty: ['transform', 'opacity'],
              transitionDuration: durations.press,
              transitionTimingFunction: cssEasings.out,
            },
          ]}
        >
          {icon}
          <Text
            variant="label"
            tone={variant === 'primary' ? 'onAccent' : 'primary'}
            style={styles.label}
          >
            {label}
          </Text>
        </Animated.View>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  body: {
    minHeight: 56,
    minWidth: touchTarget,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    borderRadius: radii.md,
    borderCurve: 'continuous',
  },
  secondary: { backgroundColor: colors.surfaceRaised },
  label: { flexShrink: 1, textAlign: 'center' },
});
