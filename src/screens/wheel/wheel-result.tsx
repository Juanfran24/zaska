import { StyleSheet } from 'react-native';
import Animated, {
  FadeOut,
  useReducedMotion,
  type CSSAnimationKeyframes,
} from 'react-native-reanimated';

import { Text } from '@/components/text';
import { cssEasings, durations, radii, spacing } from '@/theme';

const slam: CSSAnimationKeyframes = {
  from: { opacity: 0, transform: [{ scale: 0.9 }] },
  to: { opacity: 1, transform: [{ scale: 1 }] },
};

const fade: CSSAnimationKeyframes = { from: { opacity: 0 }, to: { opacity: 1 } };

/** Un texto así de corto cabe en una línea con la letra más grande. */
const maxHeroLength = 6;
/** Caracteres que caben en una línea con la variante display en un móvil estrecho. */
const displayLineLength = 14;

export interface WheelResultProps {
  caption: string;
  text: string;
  color: string;
}

/** El zas: bloque de color plano con el resultado. Deja ver el puntero y la porción elegida. */
export function WheelResult({ caption, text, color }: WheelResultProps) {
  const reducedMotion = useReducedMotion();
  const lines = Math.min(Math.ceil(text.length / displayLineLength), 3);

  return (
    <Animated.View
      exiting={FadeOut.duration(durations.state)}
      // Los toques llegan al disco: se puede volver a girar sin cerrar nada.
      style={styles.position}
    >
      <Animated.View
        style={[
          styles.block,
          { backgroundColor: color },
          {
            animationName: reducedMotion ? fade : slam,
            animationDuration: durations.impact,
            animationTimingFunction: cssEasings.out,
          },
        ]}
      >
        <Text variant="label" tone="onAccent" style={styles.text}>
          {caption}
        </Text>
        <Text
          variant={text.length <= maxHeroLength ? 'hero' : 'display'}
          tone="onAccent"
          numberOfLines={lines}
          adjustsFontSizeToFit
          minimumFontScale={0.5}
          style={styles.text}
        >
          {text}
        </Text>
      </Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  position: { position: 'absolute', left: 0, right: 0, bottom: 0, pointerEvents: 'none' },
  block: {
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.lg,
    borderRadius: radii.lg,
    borderCurve: 'continuous',
  },
  text: { textAlign: 'center' },
});
