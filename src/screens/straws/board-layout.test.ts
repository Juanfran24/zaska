import { layOutBoard, measureStraw, minPitch, minRowHeight } from './board-layout';

const sizes = [
  [280, 170],
  [320, 330],
  [372, 440],
  [700, 600],
] as const;

describe('layOutBoard', () => {
  it.each(sizes)('en %p x %p dp coloca de 2 a 30 pajitas tocables, cada una una vez', (w, h) => {
    for (let count = 2; count <= 30; count++) {
      const { rows, pitch, rowHeight, scrolls } = layOutBoard(count, w, h);
      expect(rows.flat()).toEqual(Array.from({ length: count }, (_, i) => i));
      expect(pitch).toBeGreaterThanOrEqual(minPitch);
      expect(rowHeight).toBeGreaterThanOrEqual(Math.min(minRowHeight, h));
      expect(rowHeight * rows.length).toBeLessThanOrEqual(h);
      const lengths = rows.map((row) => row.length);
      expect(Math.max(...lengths) - Math.min(...lengths)).toBeLessThanOrEqual(1);
      expect(Math.max(...lengths) * pitch > w).toBe(scrolls);
    }
  });

  it('en un móvil normal caben las 30 sin desplazar', () => {
    expect(layOutBoard(30, 320, 380).scrolls).toBe(false);
  });

  it('en uno pequeño, 30 se desplazan en vez de encogerse', () => {
    const { scrolls, rows } = layOutBoard(30, 280, 170);
    expect(scrolls).toBe(true);
    expect(rows).toHaveLength(2);
  });
});

describe('measureStraw', () => {
  it.each([minRowHeight, 90, 190])(
    'en filas de %p dp no delata a la corta antes de sacarla',
    (h) => {
      for (let index = 0; index < 30; index++) {
        const { cup, peek, longLength, shortLength, drawThreshold, lift, shortSink } = measureStraw(
          index,
          h,
          minPitch,
        );
        // Extremo inferior respecto al borde del vaso, con el tirón máximo sin sacarla.
        expect(shortLength - peek - drawThreshold).toBeGreaterThan(0);
        expect(longLength - peek).toBeLessThanOrEqual(cup);
        // Fuera del vaso, la diferencia se ve.
        expect(lift).toBeGreaterThan(longLength - peek);
        expect(longLength - shortLength).toBeGreaterThanOrEqual(14);
        // De vuelta, la corta aún asoma, y menos que la larga.
        expect(peek - shortSink).toBeGreaterThanOrEqual(10);
        expect(shortSink).toBeGreaterThan(5);
      }
    },
  );
});
