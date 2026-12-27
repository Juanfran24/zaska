import type { ReactNode } from 'react';
import { ScrollView, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Text } from '@/components/text';
import { colors, spacing } from '@/theme';

interface DeadEndProps {
  title: string;
  message: string;
  /** Botones de salida. */
  children: ReactNode;
}

/** Aviso a pantalla completa para lo que no se puede mostrar: un enlace roto o un fallo. */
export function DeadEnd({ title, message, children }: DeadEndProps) {
  const insets = useSafeAreaInsets();
  return (
    <ScrollView
      style={styles.root}
      contentContainerStyle={[
        styles.content,
        {
          paddingTop: insets.top + spacing.xl,
          paddingBottom: insets.bottom + spacing.lg,
          paddingLeft: insets.left + spacing.lg,
          paddingRight: insets.right + spacing.lg,
        },
      ]}
    >
      <Text variant="display" accessibilityRole="header">
        {title}
      </Text>
      <Text tone="secondary" style={styles.message}>
        {message}
      </Text>
      {children}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },
  content: { flexGrow: 1, gap: spacing.md },
  // Empuja las salidas abajo, al alcance del pulgar.
  message: { flexGrow: 1 },
});
