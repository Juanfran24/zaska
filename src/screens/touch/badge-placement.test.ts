import { seededRandom } from '@/core/test-utils';

import { placeBadges, type BadgeLayout, type Obstacle } from './badge-placement';

const layout: BadgeLayout = { width: 400, height: 600, offset: 116, radius: 28, gap: 8 };

function mark(x: number, y: number, radius = 60): Obstacle {
  return { x, y, radius };
}

describe('placeBadges', () => {
  it('prefiere arriba, y si no cabe prueba abajo, izquierda y derecha', () => {
    const at = (x: number, y: number, area: Partial<BadgeLayout> = {}) =>
      placeBadges([mark(x, y)], { ...layout, ...area })[0];
    expect(at(200, 300)).toEqual({ x: 200, y: 184 });
    expect(at(200, 100)).toEqual({ x: 200, y: 216 });
    expect(at(200, 100, { height: 200 })).toEqual({ x: 84, y: 100 });
    expect(at(100, 100, { height: 200 })).toEqual({ x: 216, y: 100 });
  });

  it('acepta el borde exacto y rechaza un punto menos', () => {
    const margin = layout.radius + layout.gap;
    expect(placeBadges([mark(200, layout.offset + margin)], layout)).toEqual([
      { x: 200, y: margin },
    ]);
    expect(placeBadges([mark(200, layout.offset + margin - 1)], layout)[0]?.y).toBeGreaterThan(
      layout.offset,
    );
  });

  it('no tapa la marca de otro dedo ni otra insignia', () => {
    // El segundo está justo donde iría la insignia del primero.
    expect(placeBadges([mark(200, 300), mark(200, 170)], layout)[0]).toEqual({ x: 200, y: 416 });
    // Uno quiere bajar y el otro subir al mismo hueco.
    const [first, second] = placeBadges([mark(120, 100), mark(150, 330)], layout);
    expect(first).toEqual({ x: 120, y: 216 });
    expect(second).toEqual({ x: 150, y: 446 });
  });

  it('omite la insignia cuando no queda sitio', () => {
    expect(placeBadges([mark(50, 50)], { ...layout, width: 100, height: 100 })).toEqual([null]);
    expect(placeBadges([], layout)).toEqual([]);
  });

  it('nunca solapa nada, con hasta 10 dedos en cualquier posición', () => {
    const random = seededRandom(8);
    let placed = 0;
    for (let round = 0; round < 500; round++) {
      const marks = Array.from({ length: 2 + (round % 9) }, () =>
        mark(random() * layout.width, random() * layout.height, 60 + random() * 24),
      );
      const badges = placeBadges(marks, layout);
      expect(badges).toHaveLength(marks.length);
      badges.forEach((badge, index) => {
        if (!badge) return;
        placed++;
        const obstacles = [
          ...marks,
          ...badges.flatMap((other, otherIndex) =>
            other && otherIndex !== index ? [{ ...other, radius: layout.radius }] : [],
          ),
        ];
        for (const other of obstacles) {
          expect(Math.hypot(other.x - badge.x, other.y - badge.y)).toBeGreaterThanOrEqual(
            other.radius + layout.radius,
          );
        }
      });
    }
    expect(placed).toBeGreaterThan(500);
  });
});
