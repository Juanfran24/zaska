import { StyleSheet, View } from 'react-native';
import {
  GestureDetector,
  useCompetingGestures,
  usePanGesture,
  useTapGesture,
} from 'react-native-gesture-handler';
import Animated, {
  ReduceMotion,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { Text } from '@/components/text';
import type { StrawOutcome } from '@/core/straws';
import { colors, durations, easings, modeAccents, radii, spacing, springs } from '@/theme';

import { measureStraw } from './board-layout';

export interface StrawProps {
  index: number;
  pitch: number;
  rowHeight: number;
  /** Solo si ya ha salido: hasta entonces nada en el árbol distingue unas de otras. */
  outcome: StrawOutcome | undefined;
  disabled: boolean;
  isFirstInRow: boolean;
  isLastInRow: boolean;
  /** Se ha empezado a tirar de ella. */
  onGrab: () => void;
  /** Saca la pajita y devuelve lo que era, o undefined si ya no se podía. */
  onDraw: (index: number) => StrawOutcome | undefined;
}

/** Tiempo que la pajita recién sacada se queda a la vista antes de volver al vaso, en ms. */
const showcase = 550;
const drawnOpacity = 0.5;

const colorByOutcome = { safe: colors.win, punished: colors.lose } as const;
const descriptionByOutcome = { safe: 'larga, a salvo', punished: 'corta, te toca' } as const;

export function Straw({
  index,
  pitch,
  rowHeight,
  outcome,
  disabled,
  isFirstInRow,
  isLastInRow,
  onGrab,
  onDraw,
}: StrawProps) {
  const reducedMotion = useReducedMotion();
  const size = measureStraw(index, rowHeight, pitch);

  /** Desplazamiento vertical: negativo hacia arriba. */
  const pull = useSharedValue(0);
  const pressed = useSharedValue(0);
  const committed = useSharedValue(false);
  /** 0: recién sacada. 1: de vuelta en el vaso, ya vista. */
  const stowed = useSharedValue(0);
  const opacity = useSharedValue(1);

  const draw = () => {
    const revealed = onDraw(index);
    if (!revealed) {
      committed.set(false);
      pull.set(withSpring(0, springs.snap));
      return;
    }
    committed.set(true);
    if (reducedMotion) {
      pull.set(0);
      stowed.set(1);
      opacity.set(0);
      opacity.set(
        withTiming(drawnOpacity, { duration: durations.enter, reduceMotion: ReduceMotion.Never }),
      );
      return;
    }
    pull.set(
      withSequence(
        withTiming(-size.lift, { duration: durations.state, easing: easings.out }),
        withDelay(showcase, withSpring(0, springs.settle)),
      ),
    );
    stowed.set(withDelay(durations.state + showcase, withSpring(1, springs.settle)));
    opacity.set(
      withDelay(
        durations.state + showcase,
        withTiming(drawnOpacity, { duration: durations.enter }),
      ),
    );
  };

  const canDraw = !disabled && outcome === undefined;
  // Los objetivos vecinos quedan separados aunque los vasos se toquen.
  const hitSlop = { horizontal: -spacing.xs };

  const pan = usePanGesture({
    enabled: canDraw,
    hitSlop,
    // Solo hacia arriba; en horizontal deja paso al desplazamiento del tablero.
    activeOffsetY: -8,
    failOffsetX: [-14, 14],
    onActivate: () => {
      scheduleOnRN(onGrab);
    },
    onUpdate: ({ translationY }) => {
      if (committed.get()) return;
      pull.set(Math.min(0, translationY));
      if (-translationY < size.drawThreshold) return;
      committed.set(true);
      scheduleOnRN(draw);
    },
    onDeactivate: ({ velocityY }) => {
      if (!committed.get()) pull.set(withSpring(0, { ...springs.snap, velocity: velocityY }));
    },
  });

  const tap = useTapGesture({
    enabled: canDraw,
    hitSlop,
    // Quien duda con el dedo apoyado también cuenta.
    maxDuration: 10_000,
    onBegin: () => {
      pressed.set(withTiming(1, { duration: durations.press }));
    },
    onActivate: () => {
      if (committed.get()) return;
      committed.set(true);
      scheduleOnRN(draw);
    },
    onFinalize: () => {
      pressed.set(withTiming(0, { duration: durations.press }));
    },
  });
  const gesture = useCompetingGestures(pan, tap);

  const sink = outcome === 'punished' ? size.shortSink : 0;
  const strawStyle = useAnimatedStyle(() => ({
    opacity: opacity.get(),
    transform: [
      { translateY: pull.get() - (reducedMotion ? 0 : 5) * pressed.get() + sink * stowed.get() },
    ],
  }));

  const number = index + 1;
  return (
    <GestureDetector gesture={gesture}>
      <View
        accessible
        accessibilityRole="button"
        accessibilityLabel={
          outcome ? `Pajita ${number}, ${descriptionByOutcome[outcome]}` : `Pajita ${number}`
        }
        accessibilityHint={canDraw ? 'Saca esta pajita' : undefined}
        accessibilityState={{ disabled: !canDraw }}
        accessibilityActions={canDraw ? [{ name: 'activate' }] : []}
        onAccessibilityAction={canDraw ? draw : undefined}
        style={{ width: pitch, height: rowHeight }}
      >
        <Animated.View
          style={[
            styles.straw,
            {
              top: rowHeight - size.cup - size.peek,
              left: (pitch - size.width) / 2,
              width: size.width,
              height: outcome === 'punished' ? size.shortLength : size.longLength,
              borderTopLeftRadius: size.width / 2,
              borderTopRightRadius: size.width / 2,
              backgroundColor: outcome ? colorByOutcome[outcome] : modeAccents.straws,
            },
            strawStyle,
          ]}
        >
          <View style={styles.mouth} />
          <View style={styles.pleat} />
          <View style={styles.pleat} />
        </Animated.View>
        <View
          style={[
            styles.cup,
            { height: size.cup },
            isFirstInRow && styles.cupStart,
            isLastInRow && styles.cupEnd,
          ]}
        >
          <Text variant="caption" tone="secondary" maxFontSizeMultiplier={1.4}>
            {number}
          </Text>
        </View>
      </View>
    </GestureDetector>
  );
}

const styles = StyleSheet.create({
  straw: { position: 'absolute', alignItems: 'stretch', overflow: 'hidden', gap: 3 },
  mouth: {
    height: 7,
    margin: 2,
    marginBottom: 1,
    borderRadius: radii.full,
    backgroundColor: colors.onAccent,
    opacity: 0.6,
  },
  /** Fuelle de la pajita. */
  pleat: { height: 2, backgroundColor: colors.onAccent, opacity: 0.35 },
  cup: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surface,
  },
  cupStart: { borderTopLeftRadius: radii.sm, borderBottomLeftRadius: radii.md },
  cupEnd: { borderTopRightRadius: radii.sm, borderBottomRightRadius: radii.md },
});
