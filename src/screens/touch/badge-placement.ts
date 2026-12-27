export interface Point {
  readonly x: number;
  readonly y: number;
}

/** Marca de un dedo, simplificada al círculo que la contiene. */
export interface Obstacle extends Point {
  readonly radius: number;
}

export interface BadgeLayout {
  readonly width: number;
  readonly height: number;
  /** Distancia del dedo al centro de su insignia. */
  readonly offset: number;
  readonly radius: number;
  /** Aire mínimo con los bordes y con todo lo demás. */
  readonly gap: number;
}

/** En orden de preferencia: arriba es donde menos tapa la mano. */
const directions: readonly Point[] = [
  { x: 0, y: -1 },
  { x: 0, y: 1 },
  { x: -1, y: 0 },
  { x: 1, y: 0 },
];

/**
 * Coloca junto a cada marca una insignia que no pise otra marca ni otra insignia ni se
 * salga del área. Devuelve su centro, o null donde no hay sitio: la marca ya lleva la
 * misma letra dentro, así que omitirla confunde menos que encimarla.
 */
export function placeBadges(
  marks: readonly Obstacle[],
  { width, height, offset, radius, gap }: BadgeLayout,
): (Point | null)[] {
  const badges: Obstacle[] = [];
  const margin = radius + gap;

  return marks.map((mark) => {
    const others = marks.filter((other) => other !== mark);
    const isFree = ({ x, y }: Point) =>
      x >= margin &&
      x <= width - margin &&
      y >= margin &&
      y <= height - margin &&
      [...others, ...badges].every(
        (other) => Math.hypot(other.x - x, other.y - y) >= other.radius + margin,
      );
    const spot = directions
      .map((direction) => ({
        x: mark.x + direction.x * offset,
        y: mark.y + direction.y * offset,
      }))
      .find(isFree);
    if (!spot) return null;
    badges.push({ ...spot, radius });
    return spot;
  });
}
