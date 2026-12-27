import { router } from 'expo-router';
import { useRef, type ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Text } from '@/components/text';
import { playFeedback } from '@/services/feedback';
import { colors, radii, spacing, touchTarget } from '@/theme';

/** Más que la transición entre pantallas, en ms. */
const doubleTapWindow = 400;

/** Alto de la cabecera sin el margen seguro superior. */
export const screenHeaderHeight = 56;

export interface ScreenProps {
  title: string;
  /** Color de la flecha de volver: el acento del modo. */
  accent?: string;
  /** Acción a la derecha de la cabecera, con objetivo táctil de 48 dp o más. */
  headerRight?: ReactNode;
  /**
   * padded: contenido bajo la cabecera, con márgenes seguros.
   * bleed: contenido a pantalla completa, con la cabecera flotando encima.
   */
  layout?: 'padded' | 'bleed';
  children: ReactNode;
}

export function Screen({
  title,
  accent = colors.text,
  headerRight,
  layout = 'padded',
  children,
}: ScreenProps) {
  const insets = useSafeAreaInsets();
  const lastBackAt = useRef(0);
  const headerOffset = insets.top + screenHeaderHeight;
  const sidePadding = {
    paddingLeft: insets.left + spacing.lg,
    paddingRight: insets.right + spacing.lg,
  };

  const goBack = () => {
    // El segundo toque de un doble toque llega antes de que cambie la pantalla y saltaría dos.
    // Es una ventana y no un bloqueo porque la pantalla puede impedir la salida.
    if (Date.now() - lastBackAt.current < doubleTapWindow) return;
    lastBackAt.current = Date.now();
    playFeedback('tap');
    if (router.canGoBack()) router.back();
    else router.replace('/');
  };

  return (
    <View style={styles.root}>
      <View style={[styles.header, sidePadding, { paddingTop: insets.top, height: headerOffset }]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Volver"
          onPress={goBack}
          style={({ pressed }) => [styles.back, pressed && styles.backPressed]}
        >
          <View style={[styles.chevron, { borderColor: accent }]} />
        </Pressable>
        <Text variant="title" accessibilityRole="header" numberOfLines={1} style={styles.title}>
          {title}
        </Text>
        {headerRight}
      </View>
      <View
        style={[
          styles.content,
          layout === 'padded' && [
            sidePadding,
            { paddingTop: headerOffset, paddingBottom: insets.bottom + spacing.lg },
          ],
        ]}
      >
        {children}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },
  content: { flex: 1 },
  header: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    // Se declara antes que el contenido para que los lectores de pantalla la lean primero.
    zIndex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    pointerEvents: 'box-none',
  },
  back: {
    width: touchTarget,
    height: touchTarget,
    // Alinea la flecha, no su área táctil, con el margen del contenido.
    marginLeft: -spacing.md,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radii.full,
  },
  backPressed: { backgroundColor: colors.surfaceRaised },
  chevron: {
    width: 14,
    height: 14,
    // Centra ópticamente la flecha: el vértice queda a la izquierda del cuadro.
    marginLeft: 5,
    borderLeftWidth: 3,
    borderBottomWidth: 3,
    transform: [{ rotate: '45deg' }],
  },
  title: { flex: 1, pointerEvents: 'none' },
});
