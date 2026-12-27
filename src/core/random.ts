/** Devuelve un número en [0, 1), con el mismo contrato que Math.random. */
export type RandomSource = () => number;

// eslint-disable-next-line no-restricted-properties -- único punto de entrada del azar real
export const defaultRandom: RandomSource = () => Math.random();

/** Entero uniforme en [0, maxExclusive). */
export function randomInt(maxExclusive: number, random: RandomSource = defaultRandom): number {
  if (!Number.isInteger(maxExclusive) || maxExclusive < 1) {
    throw new RangeError(`maxExclusive debe ser un entero positivo: ${maxExclusive}`);
  }
  return Math.floor(random() * maxExclusive);
}

export function pickOne<T>(items: readonly T[], random: RandomSource = defaultRandom): T {
  if (items.length === 0) throw new RangeError('No se puede elegir de una lista vacía');
  return items[randomInt(items.length, random)] as T;
}

/** Fisher-Yates sobre una copia: cada permutación es equiprobable. */
export function shuffle<T>(items: readonly T[], random: RandomSource = defaultRandom): T[] {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const j = randomInt(i + 1, random);
    const current = result[i] as T;
    result[i] = result[j] as T;
    result[j] = current;
  }
  return result;
}
