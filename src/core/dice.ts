import { defaultRandom, pickOne, type RandomSource } from './random';

export const diceLimits = { min: 1, max: 6 } as const;

export const dieFaces = [1, 2, 3, 4, 5, 6] as const;
export type DieFace = (typeof dieFaces)[number];

const coinSides = ['heads', 'tails'] as const;
export type CoinSide = (typeof coinSides)[number];

export function rollDice(count: number, random: RandomSource = defaultRandom): DieFace[] {
  if (!Number.isInteger(count) || count < diceLimits.min || count > diceLimits.max) {
    throw new RangeError(`Número de dados fuera de rango: ${count}`);
  }
  return Array.from({ length: count }, () => pickOne(dieFaces, random));
}

export function sumDice(faces: readonly DieFace[]): number {
  return faces.reduce<number>((sum, face) => sum + face, 0);
}

export function flipCoin(random: RandomSource = defaultRandom): CoinSide {
  return pickOne(coinSides, random);
}
