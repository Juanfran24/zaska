import { defaultRandom, pickOne, randomInt, shuffle } from '@/core/random';
import { seededRandom, sequenceRandom } from '@/core/test-utils';

const almostOne = 1 - Number.EPSILON;

function countBy(samples: number, draw: () => string): Map<string, number> {
  const counts = new Map<string, number>();
  for (let i = 0; i < samples; i++) {
    const key = draw();
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return counts;
}

function chiSquare(counts: Map<string, number>, categories: number, samples: number): number {
  const expected = samples / categories;
  return [...counts.values()].reduce((sum, count) => sum + (count - expected) ** 2 / expected, 0);
}

describe('defaultRandom', () => {
  it('respeta el rango [0, 1)', () => {
    for (let i = 0; i < 1000; i++) {
      const value = defaultRandom();
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThan(1);
    }
  });
});

describe('randomInt', () => {
  it('cubre ambos extremos sin alcanzar el máximo', () => {
    expect(randomInt(6, () => 0)).toBe(0);
    expect(randomInt(6, () => almostOne)).toBe(5);
  });

  it.each([0, -1, 1.5, NaN, Infinity])('rechaza %p como máximo', (max) => {
    expect(() => randomInt(max)).toThrow(RangeError);
  });

  it('reparte de forma uniforme', () => {
    const random = seededRandom(1);
    const counts = countBy(60_000, () => String(randomInt(6, random)));
    expect(counts.size).toBe(6);
    // Valor crítico de chi cuadrado para 5 grados de libertad y p = 0.001.
    expect(chiSquare(counts, 6, 60_000)).toBeLessThan(20.52);
  });
});

describe('pickOne', () => {
  it('elige el elemento que marca el azar', () => {
    expect(pickOne(['a', 'b', 'c'], sequenceRandom([0.5]))).toBe('b');
  });

  it('rechaza una lista vacía', () => {
    expect(() => pickOne([])).toThrow(RangeError);
  });
});

describe('shuffle', () => {
  it('conserva los elementos y no muta la entrada', () => {
    const input = Object.freeze([1, 2, 3, 4, 5]);
    const result = shuffle(input, seededRandom(7));
    expect(result).not.toBe(input);
    expect([...result].sort()).toEqual([1, 2, 3, 4, 5]);
  });

  it('admite listas vacías y de un elemento', () => {
    expect(shuffle([])).toEqual([]);
    expect(shuffle(['solo'])).toEqual(['solo']);
  });

  it('produce todas las permutaciones con la misma probabilidad', () => {
    const random = seededRandom(42);
    const counts = countBy(60_000, () => shuffle(['a', 'b', 'c'], random).join(''));
    expect(counts.size).toBe(6);
    expect(chiSquare(counts, 6, 60_000)).toBeLessThan(20.52);
  });
});
