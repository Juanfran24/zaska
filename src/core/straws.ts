import { defaultRandom, shuffle, type RandomSource } from './random';

export const strawLimits = { minParticipants: 2, maxParticipants: 30, minPunished: 1 } as const;

export interface StrawsConfig {
  readonly participants: number;
  /** Cuántas pajitas son cortas: de 1 a participantes - 1. */
  readonly punished: number;
}

export type StrawOutcome = 'safe' | 'punished';

export interface Straw {
  readonly outcome: StrawOutcome;
  readonly drawn: boolean;
}

/** El reparto queda fijado al crearla: sacar una pajita solo descubre lo que ya era. */
export interface StrawsRound {
  readonly straws: readonly Straw[];
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/** Ajusta la configuración a los límites; al bajar participantes puede bajar los castigados. */
export function clampStrawsConfig({ participants, punished }: StrawsConfig): StrawsConfig {
  const { minParticipants, maxParticipants, minPunished } = strawLimits;
  const validParticipants = clamp(participants, minParticipants, maxParticipants);
  return {
    participants: validParticipants,
    punished: clamp(punished, minPunished, validParticipants - 1),
  };
}

export function createStrawsRound(
  { participants, punished }: StrawsConfig,
  random: RandomSource = defaultRandom,
): StrawsRound {
  const { minParticipants, maxParticipants, minPunished } = strawLimits;
  if (
    !Number.isInteger(participants) ||
    participants < minParticipants ||
    participants > maxParticipants
  ) {
    throw new RangeError(`Participantes fuera de rango: ${participants}`);
  }
  if (!Number.isInteger(punished) || punished < minPunished || punished >= participants) {
    throw new RangeError(`Castigados fuera de rango: ${punished} de ${participants}`);
  }
  const straws = Array.from({ length: participants }, (_, i): Straw => ({
    outcome: i < punished ? 'punished' : 'safe',
    drawn: false,
  }));
  return { straws: shuffle(straws, random) };
}

/** Pajitas de cada tipo que siguen sin sacar. */
export function remainingStraws({ straws }: StrawsRound): Record<StrawOutcome, number> {
  const remaining = { safe: 0, punished: 0 };
  for (const { outcome, drawn } of straws) if (!drawn) remaining[outcome]++;
  return remaining;
}

export function drawnStraws({ straws }: StrawsRound): number {
  return straws.filter(({ drawn }) => drawn).length;
}

/** Acaba al salir el último castigo. Como siempre hay al menos uno, cubre también sacarlas todas. */
export function isStrawsRoundOver(round: StrawsRound): boolean {
  return remainingStraws(round).punished === 0;
}

/**
 * Saca una pajita. Devuelve la misma ronda si no hay nada que sacar: ya estaba fuera, no existe o
 * la ronda ha terminado.
 */
export function drawStraw(round: StrawsRound, index: number): StrawsRound {
  const target = round.straws[index];
  if (!target || target.drawn || isStrawsRoundOver(round)) return round;
  return {
    straws: round.straws.map((straw, i) => (i === index ? { ...straw, drawn: true } : straw)),
  };
}
