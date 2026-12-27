import { useFocusEffect } from 'expo-router';
import { useCallback, useRef } from 'react';

/**
 * Navega una sola vez hasta que la pantalla recupera el foco: el segundo toque de un doble toque
 * llega antes de que cambie de pantalla y abriría dos, o volvería dos veces. No sirve si algo
 * puede impedir la salida, porque el foco no se iría y no se podría reintentar.
 */
export function useNavigateOnce() {
  const leaving = useRef(false);
  useFocusEffect(
    useCallback(() => {
      leaving.current = false;
    }, []),
  );
  return (navigate: () => void) => {
    if (leaving.current) return;
    leaving.current = true;
    navigate();
  };
}
