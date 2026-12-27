import { defaultRandom, pickOne, shuffle, type RandomSource } from './random';

export type TeamCount = 2 | 3 | 4;

export type SelectionRule =
  | { readonly kind: 'winner' }
  | { readonly kind: 'teams'; readonly teams: TeamCount }
  | { readonly kind: 'order' };

export type SelectionOutcome<T> =
  | { readonly kind: 'winner'; readonly winner: T }
  /** Un grupo por equipo: A, B, C y D. */
  | { readonly kind: 'teams'; readonly teams: readonly (readonly T[])[] }
  /** De primero a último. */
  | { readonly kind: 'order'; readonly order: readonly T[] };

/**
 * Menos de dos no es una elección, y un equipo vacío no es un equipo.
 * Es un worklet porque Dedos lo consulta en el hilo de UI con cada toque.
 */
export function minimumParticipants(rule: SelectionRule): number {
  'worklet';
  return rule.kind === 'teams' ? rule.teams : 2;
}

/**
 * Reparte en equipos cuyos tamaños difieren como mucho en uno. Se baraja también qué
 * equipos se quedan con los sobrantes: si no, el A sería siempre el más numeroso.
 */
export function splitIntoTeams<T>(
  participants: readonly T[],
  teamCount: number,
  random: RandomSource = defaultRandom,
): T[][] {
  const teams = Array.from({ length: teamCount }, (): T[] => []);
  const turns = shuffle(teams, random);
  shuffle(participants, random).forEach((participant, index) => {
    turns[index % teamCount]?.push(participant);
  });
  return teams;
}

export function resolveSelection<T>(
  rule: SelectionRule,
  participants: readonly T[],
  random: RandomSource = defaultRandom,
): SelectionOutcome<T> {
  const minimum = minimumParticipants(rule);
  if (participants.length < minimum) {
    throw new RangeError(`Hacen falta ${minimum} participantes y hay ${participants.length}`);
  }
  switch (rule.kind) {
    case 'winner':
      return { kind: 'winner', winner: pickOne(participants, random) };
    case 'teams':
      return { kind: 'teams', teams: splitIntoTeams(participants, rule.teams, random) };
    case 'order':
      return { kind: 'order', order: shuffle(participants, random) };
  }
}
