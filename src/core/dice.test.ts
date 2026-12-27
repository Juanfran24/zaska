import { flipCoin, rollDice, sumDice } from '@/core/dice';
import { seededRandom, sequenceRandom } from '@/core/test-utils';

const almostOne = 1 - Number.EPSILON;

function chiSquare(counts: ReadonlyMap<unknown, number>, categories: number): number {
  const total = [...counts.values()].reduce((sum, count) => sum + count, 0);
  const expected = total / categories;
  return [...counts.values()].reduce((sum, count) => sum + (count - expected) ** 2 / expected, 0);
}

function tally<T>(values: readonly T[]): Map<T, number> {
  const counts = new Map<T, number>();
  for (const value of values) counts.set(value, (counts.get(value) ?? 0) + 1);
  return counts;
}

describe('rollDice', () => {
  it('cubre las caras 1 y 6 en los extremos del azar', () => {
    expect(rollDice(2, sequenceRandom([0, almostOne]))).toEqual([1, 6]);
  });

  it.each([1, 2, 3, 4, 5, 6])('lanza %p dados', (count) => {
    expect(rollDice(count, seededRandom(count))).toHaveLength(count);
  });

  it.each([0, 7, 1.5, NaN])('rechaza %p dados', (count) => {
    expect(() => rollDice(count)).toThrow(RangeError);
  });

  it('reparte las seis caras de forma uniforme en cada dado', () => {
    const random = seededRandom(17);
    const rolls = Array.from({ length: 60_000 }, () => rollDice(2, random));
    for (const die of [0, 1]) {
      const counts = tally(rolls.map((roll) => roll[die]));
      expect([...counts.keys()].sort()).toEqual([1, 2, 3, 4, 5, 6]);
      // Valor crítico de chi cuadrado para 5 grados de libertad y p = 0.001.
      expect(chiSquare(counts, 6)).toBeLessThan(20.52);
    }
  });

  it('los dados de una tirada son independientes', () => {
    const random = seededRandom(18);
    const pairs = tally(Array.from({ length: 72_000 }, () => rollDice(2, random).join()));
    expect(pairs.size).toBe(36);
    // Valor crítico para 35 grados de libertad y p = 0.001.
    expect(chiSquare(pairs, 36)).toBeLessThan(66.62);
  });
});

describe('sumDice', () => {
  it('suma todas las caras', () => {
    expect(sumDice([6, 6, 6, 6, 6, 6])).toBe(36);
    expect(sumDice([4])).toBe(4);
  });
});

describe('flipCoin', () => {
  it('sale cara o cruz según la mitad en la que cae el azar', () => {
    expect(flipCoin(() => 0)).toBe('heads');
    expect(flipCoin(() => 0.5)).toBe('tails');
    expect(flipCoin(() => almostOne)).toBe('tails');
  });

  it('las dos salen igual de a menudo', () => {
    const random = seededRandom(8);
    const counts = tally(Array.from({ length: 40_000 }, () => flipCoin(random)));
    expect(counts.size).toBe(2);
    // Valor crítico para 1 grado de libertad y p = 0.001.
    expect(chiSquare(counts, 2)).toBeLessThan(10.83);
  });
});
