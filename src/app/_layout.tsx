import {
  DarkTheme,
  router,
  Stack,
  ThemeProvider,
  usePathname,
  type ErrorBoundaryProps,
} from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { StyleSheet } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import { Button } from '@/components/button';
import { DeadEnd } from '@/components/dead-end';
import { preloadFeedback } from '@/services/feedback';
import { colors, durations } from '@/theme';

// Por defecto tarda 400 ms en irse. Expo Router lo oculta en cuanto pinta la primera pantalla.
SplashScreen.setOptions({ duration: durations.state, fade: true });

const navigationTheme = {
  ...DarkTheme,
  colors: { ...DarkTheme.colors, background: colors.background, text: colors.text },
};

/** Último recurso: el fallo está en el propio layout y no hay navegación a la que volver. */
export function ErrorBoundary({ retry }: ErrorBoundaryProps) {
  return (
    <DeadEnd
      title="Zaska se ha atascado"
      message="Tus listas y ajustes siguen guardados. Si vuelve a pasar, cierra la app y ábrela de nuevo."
    >
      <Button label="Reintentar" onPress={() => void retry()} />
    </DeadEnd>
  );
}

/** Fallo dentro de una pantalla: el resto de la app sigue viva y se puede salir. */
function ScreenError({ retry }: ErrorBoundaryProps) {
  const isHome = usePathname() === '/';
  return (
    <DeadEnd
      title="Esto se ha atascado"
      message="La partida se ha perdido, pero tus listas y ajustes siguen guardados."
    >
      <Button label="Reintentar" onPress={() => void retry()} />
      {!isHome && (
        <Button label="Ir al inicio" variant="secondary" onPress={() => router.dismissTo('/')} />
      )}
    </DeadEnd>
  );
}

export default function RootLayout() {
  useEffect(() => {
    void preloadFeedback();
  }, []);

  return (
    <GestureHandlerRootView style={styles.root}>
      <ThemeProvider value={navigationTheme}>
        <Stack
          unstable_screenErrorBoundary={ScreenError}
          screenOptions={{
            headerShown: false,
            contentStyle: styles.root,
            // Un fundido no desplaza nada, así que también sirve con reducir movimiento.
            animation: 'fade',
            // Solo iOS, donde serían 500 ms. En Android el fundido dura 150.
            animationDuration: durations.state,
            // El gesto de volver de iOS compite con arrastrar y deslizar en los modos.
            gestureEnabled: false,
          }}
        />
        <StatusBar style="light" />
      </ThemeProvider>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },
});
