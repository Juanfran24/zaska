import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Text } from '@/components/text';
import { modes, type Mode, type ModeId } from '@/modes';
import { playFeedback } from '@/services/feedback';
import { colors, spacing } from '@/theme';

import { ModeRow } from './mode-row';
import { SettingSwitch } from './setting-switch';

/** Lado corto, en dp, a partir del cual Android e iPadOS consideran que es una tableta. */
const tabletBreakpoint = 600;

export function HomeScreen() {
  const insets = useSafeAreaInsets();
  const window = useWindowDimensions();
  const large = Math.min(window.width, window.height) >= tabletBreakpoint;
  const [opening, setOpening] = useState<ModeId | null>(null);

  // La fila elegida sigue encendida mientras entra el modo y se apaga al volver.
  useFocusEffect(useCallback(() => setOpening(null), []));

  const open = (mode: Mode) => {
    // Un segundo toque durante la transición abriría dos pantallas.
    if (opening) return;
    playFeedback('tap');
    setOpening(mode.id);
    router.push(mode.href);
  };

  const sidePadding = {
    paddingLeft: insets.left + spacing.lg,
    paddingRight: insets.right + spacing.lg,
  };

  return (
    <ScrollView
      style={styles.root}
      contentContainerStyle={[
        styles.content,
        { paddingTop: insets.top + spacing.md, paddingBottom: insets.bottom + spacing.sm },
      ]}
      alwaysBounceVertical={false}
    >
      <View style={[styles.brand, sidePadding]}>
        <Text variant="title" accessibilityRole="header">
          Zaska
        </Text>
        <Text variant="caption" tone="secondary" style={styles.slogan}>
          Toca y que decida el azar.
        </Text>
      </View>

      <View style={styles.modes}>
        {Object.values(modes).map((mode) => (
          <ModeRow
            key={mode.id}
            mode={mode}
            large={large}
            lit={opening === mode.id}
            onPress={() => open(mode)}
          />
        ))}
      </View>

      <View style={[styles.settings, sidePadding]}>
        <SettingSwitch name="sound" label="Sonido" />
        <SettingSwitch name="haptics" label="Vibración" />
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },
  content: { flexGrow: 1, gap: spacing.sm },
  brand: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'baseline',
    columnGap: spacing.md,
  },
  slogan: { flexShrink: 1 },
  modes: { flexGrow: 1, gap: spacing.sm },
  // Con texto grande cada ajuste pasa a ocupar su propia línea.
  settings: { flexDirection: 'row', flexWrap: 'wrap', columnGap: spacing.xl, rowGap: spacing.sm },
});
