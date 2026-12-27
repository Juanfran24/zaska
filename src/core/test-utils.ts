import type { RandomSource } from './random';

/** Azar reproducible (mulberry32) para pruebas estadísticas estables. */
export function seededRandom(seed: number): RandomSource {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let mixed = Math.imul(state ^ (state >>> 15), state | 1);
    mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61);
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 2 ** 32;
  };
}

/** Devuelve los valores dados en orden; falla si se piden más de los previstos. */
export function sequenceRandom(values: readonly number[]): RandomSource {
  let index = 0;
  return () => {
    const value = values[index++];
    if (value === undefined) throw new Error('sequenceRandom se quedó sin valores');
    return value;
  };
}
