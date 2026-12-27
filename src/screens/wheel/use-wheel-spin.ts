import { useEffect } from 'react';
import { usePanGesture } from 'react-native-gesture-handler';
import {
  cancelAnimation,
  ReduceMotion,
  useAnimatedReaction,
  useReducedMotion,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { scheduleOnRN, scheduleOnUI } from 'react-native-worklets';

import {
  angularVelocity,
  avoidDivisions,
  buttonSpin,
  centeredRotation,
  divisionsCrossed,
  flickSpin,
  shortestAngle,
  sliceAtPointer,
  spinProgress,
  type Spin,
} from '@/core/wheel';
import { playFeedback } from '@/services/feedback';
import { durations, easings, springs } from '@/theme';

import type { IdleReason } from './game-state';

/** Mismo límite que el servicio de feedback, aplicado aquí para no saturar el paso a JS. */
const tickInterval = 40;

/** Radianes que se dobla el puntero cuando lo golpea una división. */
const pointerDeflection = 0.35;

/** Fracción del radio junto al eje donde el ángulo del dedo deja de ser fiable. */
const deadZone = 0.15;

export interface WheelSpinOptions {
  sliceCount: number;
  diameter: number;
  /** Las tres se llaman en el hilo de JS y no deben depender del render en que se lanzó el giro. */
  onSpin: () => void;
  onStop: (slice: number) => void;
  onInterrupt: (reason: IdleReason) => void;
}

/**
 * Movimiento del disco, entero en el hilo de UI. La inercia es un withTiming cuya curva es
 * la solución exacta de la física de core/wheel. Frente a withDecay, tiene rozamiento seco y
 * un final conocido; frente a useFrameCallback, arranca desde el gesto sin pasar por JS y no
 * deja nada corriendo en reposo.
 */
export function useWheelSpin({
  sliceCount,
  diameter,
  onSpin,
  onStop,
  onInterrupt,
}: WheelSpinOptions) {
  const reducedMotion = useReducedMotion();
  const rotation = useSharedValue(centeredRotation(sliceCount));
  const pointerTilt = useSharedValue(0);
  const glow = useSharedValue(0);
  const isSpinning = useSharedValue(false);
  const slices = useSharedValue(sliceCount);
  const lastTickAt = useSharedValue(0);
  const fingerAngle = useSharedValue<number | null>(null);
  const fingerCount = useSharedValue(1);

  useEffect(() => {
    slices.set(sliceCount);
  }, [slices, sliceCount]);

  const setSpinning = (spinning: boolean) => {
    'worklet';
    isSpinning.set(spinning);
    glow.set(withTiming(spinning ? 1 : 0, { duration: durations.state, easing: easings.out }));
  };

  const launch = (planned: Spin, count: number) => {
    'worklet';
    // Primero termina el giro anterior: su aviso de fin no debe apagar el nuevo.
    cancelAnimation(rotation);
    setSpinning(true);
    slices.set(count);
    const spin = avoidDivisions(planned, rotation.get(), count);
    rotation.set(
      withTiming(
        rotation.get() + spin.distance,
        {
          duration: spin.duration * 1000,
          easing: (timeFraction) => {
            'worklet';
            return spinProgress(spin, timeFraction);
          },
          // El movimiento reducido ya viene en el recorrido; saltárselo daría el resultado de golpe.
          reduceMotion: ReduceMotion.Never,
        },
        (finished) => {
          'worklet';
          setSpinning(false);
          if (finished) scheduleOnRN(onStop, sliceAtPointer(rotation.get(), slices.get()));
        },
      ),
    );
  };

  useAnimatedReaction(
    () => rotation.get(),
    (current, previous) => {
      if (previous === null || divisionsCrossed(previous, current, slices.get()) === 0) return;

      if (!reducedMotion) {
        // El borde del disco arrastra la punta: gira al revés que el disco.
        pointerTilt.set(-Math.sign(current - previous) * pointerDeflection);
        pointerTilt.set(withSpring(0, springs.snap));
      }

      const now = performance.now();
      if (now - lastTickAt.get() < tickInterval) return;
      lastTickAt.set(now);
      scheduleOnRN(playFeedback, 'tick');
    },
  );

  const radius = diameter / 2;

  const gesture = usePanGesture({
    enabled: sliceCount > 1,
    onBegin: () => {
      'worklet';
      if (!isSpinning.get()) return;
      cancelAnimation(rotation);
      scheduleOnRN(onInterrupt, 'braked');
    },
    onActivate: () => {
      'worklet';
      fingerAngle.set(null);
      scheduleOnRN(onInterrupt, 'ready');
    },
    onUpdate: (event) => {
      'worklet';
      const x = event.x - radius;
      const y = event.y - radius;
      // Junto al eje, o al cambiar de dedo, se vuelve a agarrar en lugar de dar un salto.
      const lostGrip =
        Math.hypot(x, y) < radius * deadZone || event.numberOfPointers !== fingerCount.get();
      fingerCount.set(event.numberOfPointers);
      if (lostGrip) {
        fingerAngle.set(null);
        return;
      }
      const angle = Math.atan2(y, x);
      const previous = fingerAngle.get();
      if (previous !== null) rotation.set(rotation.get() + shortestAngle(previous, angle));
      fingerAngle.set(angle);
    },
    onDeactivate: (event) => {
      'worklet';
      if (event.canceled) {
        scheduleOnRN(onInterrupt, 'ready');
        return;
      }
      const velocity = angularVelocity(
        event.x - radius,
        event.y - radius,
        event.velocityX,
        event.velocityY,
        radius / 3,
      );
      const spin = flickSpin(velocity, reducedMotion);
      if (spin) {
        scheduleOnRN(onSpin);
        launch(spin, slices.get());
      } else {
        scheduleOnRN(onInterrupt, 'too-weak');
      }
    },
  });

  /**
   * El giro del botón: mismo movimiento, con la fuerza al azar. Recibe el número de porciones
   * porque al quitar una se lanza antes de que React pinte el disco nuevo.
   */
  const spin = (count: number) => {
    onSpin();
    scheduleOnUI(launch, buttonSpin(reducedMotion), count);
  };

  return { gesture, rotation, pointerTilt, glow, spin };
}
