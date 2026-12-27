import { StyleSheet, View } from 'react-native';

import type { StrawOutcome } from '@/core/straws';
import { radii } from '@/theme';

export interface StrawGlyphProps {
  outcome: StrawOutcome;
  color: string;
  height: number;
}

/** Larga o corta, siempre sobre la silueta de la larga: la diferencia se ve sin comparar dos. */
export function StrawGlyph({ outcome, color, height }: StrawGlyphProps) {
  const width = Math.max(8, height * 0.16);
  return (
    <View
      style={[styles.outline, { width, height, borderColor: color, borderWidth: width * 0.16 }]}
    >
      <View style={{ height: outcome === 'safe' ? '100%' : '40%', backgroundColor: color }} />
    </View>
  );
}

const styles = StyleSheet.create({
  outline: { justifyContent: 'flex-end', overflow: 'hidden', borderRadius: radii.full },
});
