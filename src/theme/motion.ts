import { cubicBezier, Easing } from 'react-native-reanimated';

/** Milisegundos. */
export const durations = {
  press: 120,
  state: 180,
  enter: 260,
  /** Expansión del bloque de color que anuncia un resultado. */
  impact: 320,
} as const;

/** Para withTiming y animaciones de layout. */
export const easings = {
  out: Easing.bezier(0.23, 1, 0.32, 1),
  inOut: Easing.bezier(0.77, 0, 0.175, 1),
} as const;

/** Para transitionTimingFunction y animationTimingFunction (CSS de Reanimated). */
export const cssEasings = {
  out: cubicBezier(0.23, 1, 0.32, 1),
} as const;

/** Para withSpring. */
export const springs = {
  /** Asentar sin rebote. */
  settle: { duration: 400, dampingRatio: 1 },
  /** Volver a su sitio tras un gesto; combínalo con la velocidad del dedo. */
  snap: { duration: 400, dampingRatio: 0.8 },
  /** Rebote del resultado. Solo para lo que acaba de ganar o aterrizar. */
  impact: { duration: 500, dampingRatio: 0.55 },
} as const;
