import {
  Canvas,
  Circle,
  Group,
  matchFont,
  Path,
  RadialGradient,
  Text,
  vec,
  type SkFont,
  type Transforms3d,
} from '@shopify/react-native-skia';
import { useState, type ReactNode } from 'react';
import { Platform, StyleSheet } from 'react-native';
import { useDerivedValue, type SharedValue } from 'react-native-reanimated';

import type { SelectionOutcome } from '@/core/selection';
import {
  colors,
  participantColor,
  spacing,
  teamIdentities,
  typography,
  type TeamShape,
} from '@/theme';

import { placeBadges, type Point } from './badge-placement';
import { fingerLabel } from './messages';
import type { FingerSlot, Round } from './round';

export interface ArenaSize {
  readonly width: number;
  readonly height: number;
}

interface FingerProps {
  round: Round;
  slot: FingerSlot;
  size: ArenaSize;
}

// Geometría en dp. Una yema ocupa unos 60 de diámetro: todo lo que haya que leer queda fuera.
const ringRadius = 52;
const ringWidth = 8;
const arcRadius = 66;
const arcWidth = 5;
const haloRadius = 88;
const liveLabelOffset = 94;
const badgeOffset = 116;
const badgeRadius = 28;
/** Radio del bloque del ganador, como parte del lado corto: queda por debajo de media pantalla. */
const discRatio = 0.46;

/** Círculo que empieza arriba y avanza en el sentido del reloj, para recortarlo con `end`. */
const arcPath = `M 0 ${-arcRadius} A ${arcRadius} ${arcRadius} 0 0 1 0 ${arcRadius} A ${arcRadius} ${arcRadius} 0 0 1 0 ${-arcRadius}`;

/** Centradas en el dedo y con un área parecida. `radius` es el del círculo que las contiene. */
const markShapes: Record<TeamShape, { readonly path: string; readonly radius: number }> = {
  circle: { path: 'M 0 -60 A 60 60 0 0 1 0 60 A 60 60 0 0 1 0 -60 Z', radius: 60 },
  triangle: { path: 'M 0 -84 L 73 42 L -73 42 Z', radius: 84 },
  square: { path: 'M -53 -53 H 53 V 53 H -53 Z', radius: 75 },
  diamond: { path: 'M 0 -76 L 76 0 L 0 76 L -76 0 Z', radius: 76 },
};

/** Los tamaños de `typography`, que Skia no puede heredar. */
function createFonts() {
  // Android no conoce "System": sin una familia real, Skia no dibuja nada.
  const fontFamily = Platform.select({ ios: 'System', default: 'sans-serif' });
  const font = (variant: 'hero' | 'display' | 'title') =>
    matchFont({
      fontFamily,
      fontSize: typography[variant].fontSize,
      fontWeight: typography[variant].fontWeight,
    });
  return { hero: font('hero'), display: font('display'), title: font('title') };
}

/** Texto centrado en el origen por su caja visible, no por su línea base. */
function CenteredText({ text, font, color }: { text: string; font: SkFont; color: string }) {
  const bounds = font.measureText(text);
  return (
    <Text
      text={text}
      font={font}
      color={color}
      x={-(bounds.x + bounds.width / 2)}
      y={-(bounds.y + bounds.height / 2)}
    />
  );
}

/**
 * Coloca una etiqueta fuera del dedo: por encima, o por debajo si arriba no cabe
 * (`reach` es lo que ocupa hacia ese lado), y sin salirse por los laterales.
 */
function useLabelTransform(
  { x, y }: FingerSlot,
  size: ArenaSize,
  offset: number,
  reach: number,
  halfWidth: number,
) {
  return useDerivedValue((): Transforms3d => {
    const side = y.get() < reach ? 1 : -1;
    const margin = halfWidth + spacing.sm;
    return [
      { translateX: Math.min(Math.max(x.get(), margin), size.width - margin) },
      { translateY: y.get() + side * offset },
    ];
  });
}

interface LiveFingerProps extends FingerProps {
  index: number;
  font: SkFont;
  pulsingRadius: SharedValue<number>;
  haloOpacity: SharedValue<number>;
}

function LiveFinger({
  round,
  slot,
  size,
  index,
  font,
  pulsingRadius,
  haloOpacity,
}: LiveFingerProps) {
  const color = participantColor(index);
  const { x, y, presence } = slot;
  const { countdown, dim, reducedMotion } = round;

  const transform = useDerivedValue((): Transforms3d => [
    { translateX: x.get() },
    { translateY: y.get() },
    { scale: reducedMotion ? 1 : 0.9 + 0.1 * presence.get() },
  ]);
  const opacity = useDerivedValue(() => presence.get() * (1 - dim.get()));
  const labelTransform = useLabelTransform(
    slot,
    size,
    liveLabelOffset,
    liveLabelOffset + badgeRadius,
    badgeRadius,
  );

  return (
    <Group opacity={opacity}>
      <Group transform={transform}>
        {/* Un degradado en lugar de un desenfoque: con diez dedos el coste por frame no crece. */}
        <Circle cx={0} cy={0} r={haloRadius} opacity={haloOpacity}>
          <RadialGradient
            c={vec(0, 0)}
            r={haloRadius}
            colors={[`${color}00`, `${color}80`, `${color}00`]}
            positions={[0.4, ringRadius / haloRadius, 1]}
          />
        </Circle>
        <Circle
          cx={0}
          cy={0}
          r={pulsingRadius}
          color={color}
          style="stroke"
          strokeWidth={ringWidth}
        />
        <Path
          path={arcPath}
          end={countdown}
          color={colors.text}
          style="stroke"
          strokeWidth={arcWidth}
        />
      </Group>
      <Group transform={labelTransform}>
        <CenteredText text={fingerLabel(index)} font={font} color={color} />
      </Group>
    </Group>
  );
}

interface WinnerDiscProps extends FingerProps {
  index: number;
  numberFont: SkFont;
  wordFont: SkFont;
}

/** El zas: el anillo del ganador se expande en un bloque plano con el resultado en tinta. */
function WinnerDisc({ round, slot, size, index, numberFont, wordFont }: WinnerDiscProps) {
  const color = participantColor(index);
  const radius = Math.min(size.width, size.height) * discRatio;
  const glowRadius = radius * 1.25;
  const { x, y, pop } = slot;
  const { flood, reducedMotion } = round;

  const position = useDerivedValue((): Transforms3d => [
    { translateX: x.get() },
    { translateY: y.get() },
  ]);
  const discRadius = useDerivedValue(() =>
    reducedMotion ? radius : ringRadius + (radius - ringRadius) * flood.get(),
  );
  // Arranca con el tamaño exacto del anillo, así que no necesita fundido para no aparecer de la nada.
  const discOpacity = useDerivedValue(() => (reducedMotion || flood.get() === 0 ? flood.get() : 1));
  const contentOpacity = useDerivedValue(() => Math.min(1, pop.get()));
  const contentScale = useDerivedValue((): Transforms3d => [
    { scale: reducedMotion ? 1 : 0.9 + 0.1 * pop.get() },
  ]);
  const numberTransform = useLabelTransform(slot, size, radius * 0.54, radius, ringRadius);
  const wordTransform = useLabelTransform(slot, size, radius * 0.86, radius, ringRadius);

  return (
    <>
      <Group transform={position}>
        <Circle cx={0} cy={0} r={glowRadius} opacity={contentOpacity}>
          <RadialGradient
            c={vec(0, 0)}
            r={glowRadius}
            colors={[`${color}80`, `${color}00`]}
            positions={[radius / glowRadius, 1]}
          />
        </Circle>
        <Circle cx={0} cy={0} r={discRadius} color={color} opacity={discOpacity} />
      </Group>
      <Group opacity={contentOpacity}>
        <Group transform={numberTransform}>
          <Group transform={contentScale}>
            <CenteredText text={fingerLabel(index)} font={numberFont} color={colors.onAccent} />
          </Group>
        </Group>
        <Group transform={wordTransform}>
          <CenteredText text="Gana" font={wordFont} color={colors.onAccent} />
        </Group>
      </Group>
    </>
  );
}

interface MarkLayerProps {
  slot: FingerSlot;
  center: Point;
  reducedMotion: boolean;
  children: ReactNode;
}

/** Todo lo que pertenece a una marca entra a la vez, aunque se dibuje en capas distintas. */
function MarkLayer({ slot, center, reducedMotion, children }: MarkLayerProps) {
  const { pop } = slot;
  const { x, y } = center;
  const transform = useDerivedValue((): Transforms3d => [
    { translateX: x },
    { translateY: y },
    { scale: reducedMotion ? 1 : 0.9 + 0.1 * pop.get() },
  ]);
  const opacity = useDerivedValue(() => Math.min(1, pop.get()));

  return (
    <Group transform={transform} opacity={opacity}>
      {children}
    </Group>
  );
}

/** Equipo o puesto de un dedo, donde estaba al cerrar la ronda. */
interface Mark {
  readonly index: number;
  readonly color: string;
  readonly shape: TeamShape;
  readonly label: string;
}

function marksFor(outcome: SelectionOutcome<number>): Mark[] {
  switch (outcome.kind) {
    case 'winner':
      return [];
    case 'teams':
      return outcome.teams.flatMap((team, teamIndex) => {
        const identity = teamIdentities[teamIndex];
        return identity ? team.map((index) => ({ index, ...identity })) : [];
      });
    case 'order':
      return outcome.order.map((index, place) => ({
        index,
        color: participantColor(index),
        shape: 'circle',
        label: `${place + 1}.º`,
      }));
  }
}

export interface ArenaCanvasProps {
  round: Round;
  size: ArenaSize;
  /** Alto disponible para las insignias, sin el pie. */
  badgeAreaHeight: number;
  outcome: SelectionOutcome<number> | null;
  /** Quiénes entraron en el sorteo y dónde estaban. */
  fingers: readonly number[];
  positions: readonly Point[];
}

export function ArenaCanvas({
  round,
  size,
  badgeAreaHeight,
  outcome,
  fingers,
  positions,
}: ArenaCanvasProps) {
  const [fonts] = useState(createFonts);
  const { pulse, reducedMotion, slots } = round;

  const pulsingRadius = useDerivedValue(() => ringRadius + 4 * pulse.get());
  const haloOpacity = useDerivedValue(() => (reducedMotion ? 0.8 : 0.5 + 0.5 * pulse.get()));

  const winner = outcome?.kind === 'winner' ? outcome.winner : null;
  const winnerSlot = winner === null ? undefined : slots[winner];
  const marks = (outcome ? marksFor(outcome) : []).flatMap((mark) => {
    const slot = slots[mark.index];
    const center = positions[fingers.indexOf(mark.index)];
    return slot && center ? [{ ...mark, slot, center }] : [];
  });
  const badges = placeBadges(
    marks.map(({ center, shape }) => ({ ...center, radius: markShapes[shape].radius })),
    {
      width: size.width,
      height: badgeAreaHeight,
      offset: badgeOffset,
      radius: badgeRadius,
      gap: spacing.xs,
    },
  );

  return (
    <Canvas style={styles.canvas}>
      {slots.map((slot, index) => (
        <LiveFinger
          key={index}
          round={round}
          slot={slot}
          size={size}
          index={index}
          font={fonts.title}
          pulsingRadius={pulsingRadius}
          haloOpacity={haloOpacity}
        />
      ))}
      {/* Primero todas las formas, para que ninguna tape la etiqueta de un vecino. */}
      {marks.map(({ index, slot, center, color, shape }) => (
        <MarkLayer key={index} slot={slot} center={center} reducedMotion={reducedMotion}>
          <Path path={markShapes[shape].path} color={color} />
        </MarkLayer>
      ))}
      {/* Dentro, para cuando el dedo se levanta. */}
      {marks.map(({ index, slot, center, label }) => (
        <MarkLayer key={index} slot={slot} center={center} reducedMotion={reducedMotion}>
          <CenteredText text={label} font={fonts.display} color={colors.onAccent} />
        </MarkLayer>
      ))}
      {/* Fuera, para leerla con el dedo encima. */}
      {marks.map(({ index, slot, color, label }, order) => {
        const badge = badges[order];
        return badge ? (
          <MarkLayer key={index} slot={slot} center={badge} reducedMotion={reducedMotion}>
            <Circle cx={0} cy={0} r={badgeRadius} color={color} />
            <CenteredText text={label} font={fonts.title} color={colors.onAccent} />
          </MarkLayer>
        ) : null;
      })}
      {winner !== null && winnerSlot ? (
        <WinnerDisc
          round={round}
          slot={winnerSlot}
          size={size}
          index={winner}
          numberFont={fonts.hero}
          wordFont={fonts.title}
        />
      ) : null}
    </Canvas>
  );
}

const styles = StyleSheet.create({
  canvas: { ...StyleSheet.absoluteFill },
});
