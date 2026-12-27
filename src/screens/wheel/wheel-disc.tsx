import {
  Canvas,
  createPicture,
  FontWeight,
  PaintStyle,
  Picture,
  Skia,
  TextAlign,
  type SkParagraph,
} from '@shopify/react-native-skia';
import { useMemo } from 'react';
import { useWindowDimensions } from 'react-native';

import { sliceColorIndexes } from '@/core/wheel';
import { colors, participantColor, participantColors } from '@/theme';

/** Color de cada porción, en orden. */
export function wheelSliceColors(count: number): string[] {
  return sliceColorIndexes(count, participantColors.length).map(participantColor);
}

/** Fracciones del radio. */
const hubRadius = 0.16;
const labelInnerRadius = 0.22;
const wideLabelRadius = 0.6;

const separatorWidth = 3;

/** Hasta este número de porciones el texto cabe en horizontal; con más, sigue el radio. */
const maxWideSlices = 4;

/** De mayor a menor: se usa el primer tamaño en que cabe entero. El mínimo legible es 14. */
const wideFontSizes = [30, 26, 22, 18, 16, 14];
const radialFontSizes = [22, 20, 18, 16, 14];
const maxLines = 3;
const maxFontScale = 1.3;

function buildLabel(text: string, fontSize: number, align: TextAlign, lines?: number) {
  return Skia.ParagraphBuilder.Make({
    textAlign: align,
    ...(lines === undefined ? null : { maxLines: lines, ellipsis: '…' }),
  })
    .pushStyle({
      color: Skia.Color(colors.onAccent),
      fontSize,
      fontStyle: { weight: FontWeight.ExtraBold },
      letterSpacing: -0.2,
    })
    .addText(text)
    .build();
}

interface FittedLabel {
  paragraph: SkParagraph;
  width: number;
  height: number;
}

/**
 * Mayor tamaño en que el texto cabe sin partir palabras. widthFor da el ancho libre para un
 * texto de cierta altura: cuanto más alto, más lejos del vértice de la porción debe quedar.
 */
function fitLabel(
  text: string,
  fontSizes: readonly number[],
  align: TextAlign,
  widthFor: (height: number) => number,
): FittedLabel {
  for (const fontSize of fontSizes) {
    const paragraph = buildLabel(text, fontSize, align);
    for (let lines = 1; lines <= maxLines; lines++) {
      const width = widthFor(lines * fontSize * 1.2);
      if (width <= 0) break;
      paragraph.layout(width);
      if (paragraph.getLineMetrics().length <= lines && paragraph.getMinIntrinsicWidth() <= width) {
        return { paragraph, width, height: paragraph.getHeight() };
      }
    }
  }

  // No cabe ni en el menor: se recorta. El texto completo sale en el resultado.
  const fontSize = fontSizes[fontSizes.length - 1] ?? 14;
  const lines = widthFor(2 * fontSize * 1.2) > 4 * fontSize ? 2 : 1;
  const width = Math.max(widthFor(lines * fontSize * 1.2), fontSize);
  const paragraph = buildLabel(text, fontSize, align, lines);
  paragraph.layout(width);
  return { paragraph, width, height: paragraph.getHeight() };
}

function drawDisc(
  labels: readonly string[],
  diameter: number,
  labelInset: number,
  fontScale: number,
) {
  const radius = diameter / 2;
  const labelEdge = radius - labelInset;
  const count = labels.length;
  const sweep = 360 / count;
  const halfSweep = Math.PI / count;
  const sliceColors = wheelSliceColors(count);
  const bounds = Skia.XYWHRect(0, 0, diameter, diameter);

  return createPicture((canvas) => {
    const fill = Skia.Paint();
    fill.setAntiAlias(true);
    const separator = Skia.Paint();
    separator.setAntiAlias(true);
    separator.setStyle(PaintStyle.Stroke);
    separator.setStrokeWidth(separatorWidth);
    separator.setColor(Skia.Color(colors.background));

    sliceColors.forEach((color, index) => {
      fill.setColor(Skia.Color(color));
      if (count === 1) {
        canvas.drawCircle(radius, radius, radius, fill);
        return;
      }
      const slice = Skia.PathBuilder.Make()
        .moveTo(radius, radius)
        // Skia mide desde la derecha; la primera porción empieza arriba.
        .arcToOval(bounds, index * sweep - 90, sweep, false)
        .close()
        .detach();
      canvas.drawPath(slice, fill);
    });

    labels.forEach((label, index) => {
      const middle = (index + 0.5) * sweep;
      canvas.save();

      if (count <= maxWideSlices) {
        const center = wideLabelRadius * radius;
        const { paragraph, width, height } = fitLabel(
          label,
          wideFontSizes.map((size) => size * fontScale),
          TextAlign.Center,
          (textHeight) => {
            const outerEdge = center + textHeight / 2;
            const innerEdge = center - textHeight / 2;
            const chord = 2 * Math.sqrt(Math.max(labelEdge ** 2 - outerEdge ** 2, 0));
            // Con una o dos porciones, los lados no estrechan el texto.
            if (count <= 2) return chord;
            return Math.min(chord, 1.9 * innerEdge * Math.tan(halfSweep));
          },
        );
        canvas.rotate(count === 1 ? 0 : middle, radius, radius);
        paragraph.paint(canvas, radius - width / 2, radius - center - height / 2);
      } else {
        const { paragraph, height } = fitLabel(
          label,
          radialFontSizes.map((size) => size * fontScale),
          TextAlign.Left,
          (textHeight) =>
            labelEdge - Math.max(labelInnerRadius * radius, textHeight / 2 / Math.tan(halfSweep)),
        );
        // El eje X apunta hacia el centro: el texto se lee desde el borde.
        canvas.rotate(middle + 90, radius, radius);
        paragraph.paint(canvas, radius - labelEdge, radius - height / 2);
      }

      canvas.restore();
    });

    if (count > 1) {
      for (let index = 0; index < count; index++) {
        const angle = (index / count) * 2 * Math.PI;
        canvas.drawLine(
          radius,
          radius,
          radius + radius * Math.sin(angle),
          radius - radius * Math.cos(angle),
          separator,
        );
      }
    }

    fill.setColor(Skia.Color(colors.background));
    canvas.drawCircle(radius, radius, hubRadius * radius, fill);
  }, bounds);
}

export interface WheelDiscProps {
  /** Referencia estable mientras no cambien las opciones. */
  labels: readonly string[];
  diameter: number;
  /** Distancia del borde a la que empieza el texto, en dp. */
  labelInset: number;
}

/** Disco inmóvil: se dibuja una vez y quien lo contiene lo rota como una textura. */
export function WheelDisc({ labels, diameter, labelInset }: WheelDiscProps) {
  const fontScale = Math.min(Math.max(useWindowDimensions().fontScale, 1), maxFontScale);
  const picture = useMemo(
    () => drawDisc(labels, diameter, labelInset, fontScale),
    [labels, diameter, labelInset, fontScale],
  );

  return (
    <Canvas style={{ width: diameter, height: diameter }}>
      <Picture picture={picture} />
    </Canvas>
  );
}
