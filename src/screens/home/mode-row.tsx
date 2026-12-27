import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Text } from '@/components/text';
import type { Mode } from '@/modes';
import { colors, spacing } from '@/theme';

import { ModeGlyph } from './mode-glyph';

const glyphSize = { regular: 96, large: 168 } as const;

interface ModeRowProps {
  mode: Mode;
  /** Pantalla de tableta: el nombre y el dibujo crecen. */
  large: boolean;
  /** Mantiene el bloque de color encendido después de soltar. */
  lit: boolean;
  onPress: () => void;
}

/** Apagada en reposo. Al pulsar se llena de golpe con el color del modo: el zas en pequeño. */
export function ModeRow({ mode, large, lit, onPress }: ModeRowProps) {
  const insets = useSafeAreaInsets();
  const { fontScale } = useWindowDimensions();
  // Con texto grande el dibujo cede sitio: "Pajitas" tiene que caber en una línea a 320 dp.
  const size =
    (large ? glyphSize.large : glyphSize.regular) / Math.min(Math.max(fontScale, 1), 1.4);

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${mode.title}. ${mode.tagline}`}
      onPress={onPress}
      style={styles.pressable}
    >
      {({ pressed }) => {
        const filled = pressed || lit;
        return (
          <View
            style={[
              styles.row,
              { paddingLeft: insets.left + spacing.lg, paddingRight: insets.right },
              filled && { backgroundColor: mode.accent },
            ]}
          >
            <View style={[styles.words, large && styles.wordsLarge]}>
              <Text variant={large ? 'hero' : 'display'} tone={filled ? 'onAccent' : 'primary'}>
                {mode.title}
              </Text>
              <Text variant={large ? 'body' : 'caption'} tone={filled ? 'onAccent' : 'secondary'}>
                {mode.tagline}
              </Text>
            </View>
            <ModeGlyph
              id={mode.id}
              size={size}
              color={filled ? colors.onAccent : mode.accent}
              ground={filled ? mode.accent : colors.background}
            />
          </View>
        );
      }}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  pressable: { flexGrow: 1 },
  row: {
    flexGrow: 1,
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: spacing.xs,
    // La ruleta se sale por el borde de la pantalla.
    overflow: 'hidden',
  },
  words: { flex: 1, gap: spacing.xs },
  wordsLarge: { gap: spacing.sm },
});
