import { StyleSheet, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  type SharedValue,
} from 'react-native-reanimated';

import { Text } from '@/components/text';
import type { StrawOutcome } from '@/core/straws';
import { colors, radii, spacing } from '@/theme';

import { StrawGlyph } from './straw-glyph';

export interface StageProps {
  turn: number;
  participants: number;
  /** Lo último que ha salido, con su texto. */
  result: StageResult | undefined;
  /** 0: turno a la espera. 1: el bloque de color con el resultado. */
  lit: SharedValue<number>;
  height: number;
}

export interface StageResult {
  readonly outcome: StrawOutcome;
  readonly headline: string;
  readonly detail: string;
}

export function Stage({ turn, participants, result, lit, height }: StageProps) {
  const reducedMotion = useReducedMotion();
  const waiting = `Turno ${turn} de ${participants}`;

  const blockStyle = useAnimatedStyle(() => {
    const progress = lit.get();
    return {
      opacity: Math.min(1, Math.max(0, progress)),
      transform: [{ scale: reducedMotion ? 1 : 0.92 + 0.08 * progress }],
    };
  });

  return (
    <View
      accessible
      accessibilityLabel={
        result ? `${result.headline}. ${result.detail}` : `${waiting}. Tira de una pajita`
      }
      style={{ minHeight: height }}
    >
      <View style={styles.waiting}>
        <Text variant="display">Turno {turn}</Text>
        <Text tone="secondary">Tira de una pajita o tócala</Text>
      </View>
      {result && (
        <Animated.View
          style={[
            styles.block,
            { backgroundColor: result.outcome === 'safe' ? colors.win : colors.lose },
            blockStyle,
          ]}
        >
          <View style={styles.words}>
            <Text variant="display" tone="onAccent" numberOfLines={1} adjustsFontSizeToFit>
              {result.headline}
            </Text>
            <Text variant="label" tone="onAccent" maxFontSizeMultiplier={1.6}>
              {result.detail}
            </Text>
          </View>
          <StrawGlyph outcome={result.outcome} color={colors.onAccent} height={height * 0.6} />
        </Animated.View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  waiting: { flex: 1, justifyContent: 'center', gap: spacing.xs },
  block: {
    position: 'absolute',
    inset: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    borderRadius: radii.lg,
    borderCurve: 'continuous',
  },
  words: { flex: 1, gap: spacing.xs },
});
