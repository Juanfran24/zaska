import { Canvas, Picture } from '@shopify/react-native-skia';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  Pressable,
  StyleSheet,
  useWindowDimensions,
  View,
  type LayoutChangeEvent,
} from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  ReduceMotion,
  useAnimatedReaction,
  useAnimatedStyle,
  useDerivedValue,
  useReducedMotion,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { scheduleOnRN, scheduleOnUI } from 'react-native-worklets';

import { Button } from '@/components/button';
import { Text } from '@/components/text';
import { defaultRandom } from '@/core/random';
import { playFeedback } from '@/services/feedback';
import { durations, radii, spacing, springs, typography } from '@/theme';

import { drawScene, type BodyShape, type Scene } from './draw';
import {
  arrangeSlots,
  firstImpact,
  planTumble,
  restingTumble,
  tumbleDuration,
  type Quat,
  type RestPose,
  type Slot,
  type TumbleStyle,
} from './tumble';

/** Lo que ha decidido core, listo para dibujarse y contarse. */
export interface TossOutcome {
  /** Orientación final de cada cuerpo. */
  readonly orientations: readonly Quat[];
  readonly headline: string;
  readonly detail?: string;
  readonly announcement: string;
}

export interface TossGameProps {
  shape: BodyShape;
  accent: string;
  /** Cómo están los cuerpos antes del primer lanzamiento. */
  initialOrientations: readonly Quat[];
  /** Qué hay sobre la mesa, para lectores de pantalla: "2 dados". */
  subject: string;
  toss: () => TossOutcome;
}

/** El lienzo sobresale de la zona para que lo que vuela no se corte en su borde. */
const overflowTop = 140;
const overflowSide = spacing.lg;
const overflowBottom = spacing.xxl;
const headlineScale = 1.2;
const detailScale = 1.3;
/** Con menos alto que este, el resultado pasa de hero a display para dejar sitio a los dados. */
const roomyHeight = 300;

const styleByShape = {
  die: { turns: 1, tilts: [2, 0.5], axis: 'free' },
  coin: { turns: 3, tilts: [-0.45, 0.16], axis: 'horizontal' },
} as const satisfies Record<BodyShape, Pick<TumbleStyle, 'turns' | 'tilts' | 'axis'>>;

const emptyScene: Scene = {
  shape: 'die',
  size: 0,
  width: 1,
  height: 1,
  originX: 0,
  originY: 0,
  bodies: [],
};

interface TableSize {
  readonly width: number;
  readonly height: number;
}

/** Dónde y a qué tamaño va cada cuerpo, en función del hueco disponible. */
function layOutTable(
  shape: BodyShape,
  count: number,
  { width, height }: TableSize,
  textHeight: number,
) {
  const tableHeight = Math.max(0, height - textHeight - spacing.md);
  const { cell, slots } = arrangeSlots(count, width - spacing.lg, tableHeight);
  const size = shape === 'die' ? Math.min(112, cell * 0.56) : Math.min(160, cell * 0.8);
  return {
    slots,
    size,
    peak: Math.min(200, height * 0.7),
    slide: shape === 'die' ? cell * 0.35 : 8,
    canvas: {
      width: width + 2 * overflowSide,
      height: height + overflowTop + overflowBottom,
      originX: width / 2 + overflowSide,
      // Un cuerpo apoyado se ve por encima de su punto de apoyo: se baja para centrarlo.
      originY: overflowTop + textHeight + tableHeight / 2 + (shape === 'die' ? size * 0.2 : 0),
    },
  };
}

function restOn(slots: readonly Slot[], orientations: readonly Quat[]): RestPose[] {
  return orientations.map((orientation, i) => {
    const { x, y } = slots[i] ?? { x: 0, y: 0 };
    return { x, y, orientation };
  });
}

/**
 * Mesa donde se lanzan dados o una moneda. Para cambiar cuántos cuerpos hay, móntala con otra
 * key: así un cambio a mitad de vuelo no deja restos.
 */
export function TossGame({ shape, accent, initialOrientations, subject, toss }: TossGameProps) {
  const reducedMotion = useReducedMotion();
  const { height: windowHeight, fontScale } = useWindowDimensions();
  const [size, setSize] = useState<TableSize>();
  const [outcome, setOutcome] = useState<TossOutcome>();
  const [isTossing, setIsTossing] = useState(false);
  /** Bloquea un segundo toque antes de que React vuelva a renderizar. */
  const tossing = useRef(false);
  const orientations = useRef(initialOrientations);

  const scene = useSharedValue(emptyScene);
  const elapsed = useSharedValue(0);
  const duration = useSharedValue(0);
  /** Instante en el que suena el golpe. */
  const landsAt = useSharedValue(0);
  /** 0: mesa apagada. 1: el bloque de color con el resultado. */
  const lit = useSharedValue(0);
  const bodiesOpacity = useSharedValue(1);

  const headlineVariant = (size?.height ?? 0) >= roomyHeight ? 'hero' : 'display';
  const textHeight =
    spacing.md +
    typography[headlineVariant].lineHeight * Math.min(fontScale, headlineScale) +
    typography.label.lineHeight * Math.min(fontScale, detailScale);
  const count = initialOrientations.length;
  // useMemo y no solo el compilador: el efecto que coloca los cuerpos depende de su identidad.
  const table = useMemo(
    () => size && layOutTable(shape, count, size, textHeight),
    [shape, count, size, textHeight],
  );

  useEffect(() => {
    if (!table) return;
    scene.set({
      shape,
      size: table.size,
      ...table.canvas,
      bodies: restOn(table.slots, orientations.current).map(restingTumble),
    });
  }, [scene, shape, table]);

  useEffect(
    () => () => {
      tossing.current = false;
      cancelAnimation(elapsed);
      cancelAnimation(lit);
      cancelAnimation(bodiesOpacity);
    },
    [elapsed, lit, bodiesOpacity],
  );

  useAnimatedReaction(
    () => duration.get() > 0 && elapsed.get() >= landsAt.get(),
    (landed, before) => {
      if (landed && before === false) scheduleOnRN(playFeedback, 'land');
    },
  );

  const settle = (next: TossOutcome) => {
    if (!tossing.current) return;
    tossing.current = false;
    setOutcome(next);
    setIsTossing(false);
    AccessibilityInfo.announceForAccessibility(next.announcement);
    lit.set(
      reducedMotion
        ? withTiming(1, { duration: durations.enter, reduceMotion: ReduceMotion.Never })
        : withSpring(1, springs.impact),
    );
  };

  const start = () => {
    if (tossing.current || !table) return;
    tossing.current = true;
    const next = toss();
    const from = restOn(table.slots, orientations.current);
    const to = restOn(table.slots, next.orientations);
    orientations.current = next.orientations;
    setIsTossing(true);
    playFeedback('roll');

    const style = { ...styleByShape[shape], peak: table.peak, slide: table.slide };
    const bodies = from.map((pose, i) => {
      const target = to[i] ?? pose;
      const pace = 1 - 0.1 * defaultRandom();
      return planTumble(pose, target, style, defaultRandom, pace);
    });
    const seconds = Math.max(...bodies.map(tumbleDuration));
    const impact = reducedMotion
      ? seconds - durations.enter / 1000
      : Math.min(...bodies.map(firstImpact));
    const base = { shape, size: table.size, ...table.canvas };
    const flying: Scene = { ...base, bodies };
    const settled: Scene = { ...base, bodies: to.map(restingTumble) };

    // En un solo paso del hilo de UI: con la escena nueva y el reloj viejo se vería el resultado
    // durante un fotograma.
    scheduleOnUI(() => {
      'worklet';
      const never = ReduceMotion.Never;
      lit.set(withTiming(0, { duration: durations.state, reduceMotion: never }));
      landsAt.set(impact);
      duration.set(seconds);
      elapsed.set(0);
      if (reducedMotion) {
        // Mismo ritmo, sin vuelo: lo anterior se apaga y el resultado aparece al final.
        bodiesOpacity.set(
          withTiming(0, { duration: durations.state, reduceMotion: never }, (finished) => {
            if (finished) scene.set(settled);
          }),
        );
      } else {
        scene.set(flying);
      }
      elapsed.set(
        withTiming(
          seconds,
          // Es un reloj: sin Never, reducir movimiento lo haría saltar al final.
          { duration: seconds * 1000, easing: Easing.linear, reduceMotion: never },
          (finished) => {
            if (finished) scheduleOnRN(settle, next);
          },
        ),
      );
    });
  };

  useAnimatedReaction(
    () => reducedMotion && duration.get() > 0 && elapsed.get() >= landsAt.get(),
    (appears, before) => {
      if (!appears || before !== false) return;
      bodiesOpacity.set(
        withTiming(1, { duration: durations.enter, reduceMotion: ReduceMotion.Never }),
      );
    },
  );

  const picture = useDerivedValue(() => drawScene(scene.get(), elapsed.get()));

  const blockStyle = useAnimatedStyle(() => {
    const progress = lit.get();
    return {
      opacity: Math.min(1, Math.max(0, progress)),
      transform: [{ scale: reducedMotion ? 1 : 0.92 + 0.08 * progress }],
    };
  });
  const bodiesStyle = useAnimatedStyle(() => ({ opacity: bodiesOpacity.get() }));

  const measure = ({ nativeEvent }: LayoutChangeEvent) => {
    const { width, height } = nativeEvent.layout;
    setSize({ width, height });
  };

  return (
    <View style={styles.root}>
      <View style={styles.center}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={outcome && !isTossing ? outcome.announcement : subject}
          accessibilityHint="Lanza"
          accessibilityState={{ busy: isTossing }}
          onPress={start}
          onLayout={measure}
          // El resultado no pasa de media pantalla, para no deslumbrar a oscuras.
          style={[styles.table, { maxHeight: windowHeight / 2 }]}
        >
          {!outcome && !isTossing && (
            <Text tone="secondary" style={styles.hint}>
              Toca para lanzar
            </Text>
          )}
          <Animated.View style={[styles.block, { backgroundColor: accent }, blockStyle]}>
            <Text
              variant={headlineVariant}
              tone="onAccent"
              numberOfLines={1}
              maxFontSizeMultiplier={headlineScale}
            >
              {outcome?.headline}
            </Text>
            <Text
              variant="label"
              tone="onAccent"
              numberOfLines={1}
              maxFontSizeMultiplier={detailScale}
            >
              {outcome?.detail}
            </Text>
          </Animated.View>
          {table && (
            <Animated.View
              style={[
                styles.canvas,
                { width: table.canvas.width, height: table.canvas.height },
                bodiesStyle,
              ]}
            >
              <Canvas style={styles.fill}>
                <Picture picture={picture} />
              </Canvas>
            </Animated.View>
          )}
        </Pressable>
      </View>
      <Button label="Lanzar" accent={accent} onPress={start} feedback={null} />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, gap: spacing.lg },
  center: { flex: 1, justifyContent: 'center' },
  table: { flex: 1 },
  fill: { flex: 1 },
  hint: { position: 'absolute', top: spacing.md, left: 0, right: 0, textAlign: 'center' },
  block: {
    position: 'absolute',
    inset: 0,
    alignItems: 'center',
    paddingTop: spacing.md,
    paddingHorizontal: spacing.md,
    borderRadius: radii.lg,
    borderCurve: 'continuous',
  },
  canvas: {
    position: 'absolute',
    top: -overflowTop,
    left: -overflowSide,
    pointerEvents: 'none',
  },
});
