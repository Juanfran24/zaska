import { useState, type ReactNode } from 'react';
import { StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import { GestureDetector } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle } from 'react-native-reanimated';

import { colors, modeAccents, spacing } from '@/theme';

import { useWheelSpin, type WheelSpinOptions } from './use-wheel-spin';
import { WheelDisc } from './wheel-disc';

const pointer = { width: 36, height: 34, border: 5 } as const;
/** Parte del puntero que asoma por encima del disco. */
const pointerOverhang = 20;
/** Franja del borde del disco que ocupa la punta: el texto empieza después. */
const labelInset = pointer.height - pointerOverhang + spacing.xs;
/** Con el margen de la pantalla, separa el disco del gesto de volver de Android. */
const sideGap = spacing.xs;

export interface WheelStageProps extends Omit<WheelSpinOptions, 'diameter' | 'sliceCount'> {
  labels: readonly string[];
  accessibilityLabel: string;
  /** Recibe cómo girar sin gesto, dado el número de porciones; pinta los controles. */
  renderControls: (spin: (count: number) => void) => ReactNode;
  /** Se superpone a la parte baja del disco. */
  children?: ReactNode;
}

export function WheelStage({
  labels,
  accessibilityLabel,
  renderControls,
  children,
  ...events
}: WheelStageProps) {
  const [diameter, setDiameter] = useState(0);
  const { gesture, rotation, pointerTilt, glow, spin } = useWheelSpin({
    ...events,
    sliceCount: labels.length,
    diameter,
  });

  const fitDisc = ({ nativeEvent: { layout } }: LayoutChangeEvent) => {
    const available = Math.min(layout.width - 2 * sideGap, layout.height - pointerOverhang);
    setDiameter(Math.max(Math.floor(available), 0));
  };

  const discStyle = useAnimatedStyle(() => ({ transform: [{ rotate: `${rotation.get()}rad` }] }));
  const pointerStyle = useAnimatedStyle(() => ({
    transform: [{ rotate: `${pointerTilt.get()}rad` }],
  }));
  const glowStyle = useAnimatedStyle(() => ({ opacity: glow.get() }));

  return (
    <>
      <View style={styles.stage} onLayout={fitDisc}>
        {diameter > 0 && (
          <View style={{ width: diameter, height: diameter, marginTop: pointerOverhang }}>
            <Animated.View style={[styles.glow, { borderRadius: diameter / 2 }, glowStyle]} />
            <GestureDetector gesture={gesture}>
              <View
                accessible
                accessibilityRole="image"
                accessibilityLabel={accessibilityLabel}
                collapsable={false}
                style={StyleSheet.absoluteFill}
              >
                <Animated.View style={discStyle}>
                  <WheelDisc labels={labels} diameter={diameter} labelInset={labelInset} />
                </Animated.View>
              </View>
            </GestureDetector>
            <Animated.View
              style={[styles.pointer, { left: (diameter - pointer.width) / 2 }, pointerStyle]}
            >
              <View style={styles.pointerOutline} />
              <View style={styles.pointerFill} />
            </Animated.View>
          </View>
        )}
        {children}
      </View>
      {renderControls(spin)}
    </>
  );
}

const styles = StyleSheet.create({
  stage: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  glow: {
    ...StyleSheet.absoluteFill,
    pointerEvents: 'none',
    // Sombra fija: solo se anima la opacidad, así que no se vuelve a calcular.
    boxShadow: `0 0 36px 4px ${modeAccents.wheel}`,
  },
  pointer: {
    position: 'absolute',
    top: -pointerOverhang,
    width: pointer.width,
    height: pointer.height,
    alignItems: 'center',
    pointerEvents: 'none',
    transformOrigin: 'top',
  },
  // El contorno separa el puntero de una porción blanca.
  pointerOutline: {
    position: 'absolute',
    borderLeftWidth: pointer.width / 2,
    borderRightWidth: pointer.width / 2,
    borderTopWidth: pointer.height,
    borderLeftColor: 'transparent',
    borderRightColor: 'transparent',
    borderTopColor: colors.background,
  },
  pointerFill: {
    position: 'absolute',
    top: 0,
    borderLeftWidth: pointer.width / 2 - pointer.border,
    borderRightWidth: pointer.width / 2 - pointer.border,
    borderTopWidth: pointer.height - 2 * pointer.border,
    borderLeftColor: 'transparent',
    borderRightColor: 'transparent',
    borderTopColor: colors.text,
  },
});
