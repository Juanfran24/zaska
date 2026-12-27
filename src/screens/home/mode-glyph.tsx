import type { ReactNode } from 'react';
import { StyleSheet, View, type ViewStyle } from 'react-native';

import type { ModeId } from '@/modes';

/**
 * Un dibujo por modo con la misma regla: varios elementos en contorno y uno lleno, el elegido.
 * Se hacen con vistas y no con Skia para no montar lienzos nativos al arrancar.
 *
 * Las medidas son unidades de un cuadro de 96, que se escala al tamaño pedido.
 */
const box = 96;
const stroke = 3;

interface GlyphColors {
  color: string;
  /** Color de detrás, para huecos y puntos sobre lo que va lleno. */
  ground: string;
}

interface ModeGlyphProps extends GlyphColors {
  id: ModeId;
  size: number;
}

export function ModeGlyph({ id, size, color, ground }: ModeGlyphProps) {
  const Drawing = drawings[id];
  return (
    <View
      accessible={false}
      importantForAccessibility="no-hide-descendants"
      style={{ width: size, height: size }}
    >
      <View style={[styles.box, { transform: [{ scale: size / box }] }]}>
        <Drawing color={color} ground={ground} />
      </View>
    </View>
  );
}

/** Rectángulo por centro y tamaño. */
function at(centerX: number, centerY: number, width: number, height = width): ViewStyle {
  return {
    position: 'absolute',
    left: centerX - width / 2,
    top: centerY - height / 2,
    width,
    height,
  };
}

const outline = (color: string): ViewStyle => ({ borderWidth: stroke, borderColor: color });

/** Dedos apoyados: uno sale elegido. */
function TouchDrawing({ color }: GlyphColors) {
  return (
    <>
      <View style={[at(20, 30, 26), styles.round, outline(color)]} />
      <View style={[at(50, 14, 22), styles.round, outline(color)]} />
      <View style={[at(24, 72, 30), styles.round, outline(color)]} />
      <View style={[at(60, 54, 46), styles.round, outline(color)]} />
      <View style={[at(60, 54, 32), styles.round, { backgroundColor: color }]} />
    </>
  );
}

/** Media ruleta asomando por el borde, con el puntero sobre la porción elegida. */
function WheelDrawing({ color }: GlyphColors) {
  const diameter = 104;
  const center = diameter / 2;
  const fill = { backgroundColor: color };
  return (
    <>
      <View style={[at(80, 48, diameter), styles.wheel]}>
        <View style={[styles.quarter, fill]} />
        <View style={[at(center, center, diameter, stroke), fill]} />
        <View style={[at(center, center, stroke, diameter), fill]} />
        {/* Encima de la porción: como borde del disco dejaría una rendija entre los dos. */}
        <View style={[StyleSheet.absoluteFill, styles.round, outline(color)]} />
      </View>
      <View style={[styles.pointer, { borderLeftColor: color }]} />
    </>
  );
}

const strawColumns = [14, 31, 48, 65, 82] as const;
const shortStraw = 65;

/** Pajitas igualadas por arriba: solo una es corta. */
function StrawsDrawing({ color }: GlyphColors) {
  return strawColumns.map((x) =>
    x === shortStraw ? (
      <View key={x} style={[at(x, 28, 11, 40), styles.round, { backgroundColor: color }]} />
    ) : (
      <View key={x} style={[at(x, 48, 11, 80), styles.round, outline(color)]} />
    ),
  );
}

const pip = 8;

function Die({ style, children }: { style: ViewStyle[]; children: ReactNode }) {
  return <View style={[styles.die, ...style]}>{children}</View>;
}

/** Dos dados: uno en contorno y otro lleno encima. */
function DiceDrawing({ color, ground }: GlyphColors) {
  const outlinePip = [styles.round, { backgroundColor: color }];
  const solidPip = [styles.round, { backgroundColor: ground }];
  return (
    <>
      <Die style={[at(32, 36, 48), outline(color), { transform: [{ rotate: '-14deg' }] }]}>
        <View style={[at(21, 21, pip), outlinePip]} />
      </Die>
      {/* Borde del color de fondo: separa el dado lleno del de detrás. */}
      <View style={[at(62, 60, 58), styles.die, { backgroundColor: ground }, styles.leaning]} />
      <Die style={[at(62, 60, 50), { backgroundColor: color }, styles.leaning]}>
        <View style={[at(13, 13, pip), solidPip]} />
        <View style={[at(37, 13, pip), solidPip]} />
        <View style={[at(25, 25, pip), solidPip]} />
        <View style={[at(13, 37, pip), solidPip]} />
        <View style={[at(37, 37, pip), solidPip]} />
      </Die>
    </>
  );
}

const drawings: Record<ModeId, (props: GlyphColors) => ReactNode> = {
  touch: TouchDrawing,
  wheel: WheelDrawing,
  straws: StrawsDrawing,
  dice: DiceDrawing,
};

const styles = StyleSheet.create({
  box: { width: box, height: box, transformOrigin: 'top left' },
  round: { borderRadius: box },
  die: { borderRadius: 11, borderCurve: 'continuous' },
  leaning: { transform: [{ rotate: '12deg' }] },
  // Girada 45 grados, la porción llena queda a la izquierda, frente al puntero.
  wheel: { borderRadius: box, overflow: 'hidden', transform: [{ rotate: '-45deg' }] },
  quarter: { position: 'absolute', left: 0, top: 0, width: '50%', height: '50%' },
  pointer: {
    position: 'absolute',
    left: 8,
    top: 39,
    borderTopWidth: 9,
    borderBottomWidth: 9,
    borderLeftWidth: 14,
    borderTopColor: 'transparent',
    borderBottomColor: 'transparent',
  },
});
