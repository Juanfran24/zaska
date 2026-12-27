import {
  minimumParticipants,
  resolveSelection,
  splitIntoTeams,
  type SelectionRule,
  type TeamCount,
} from '@/core/selection';
import { seededRandom } from '@/core/test-utils';

const almostOne = 1 - Number.EPSILON;
const teamCounts: readonly TeamCount[] = [2, 3, 4];

/** Valores críticos de chi cuadrado con p = 0,001, por grados de libertad. */
const critical = { 2: 13.82, 5: 20.52, 9: 27.88, 23: 49.73 } as const;

function fingers(count: number): number[] {
  return Array.from({ length: count }, (_, index) => index);
}

/** Chi cuadrado frente al reparto uniforme; falla si falta o sobra alguna categoría. */
function chiSquare(samples: number, categories: number, draw: () => string): number {
  const counts = new Map<string, number>();
  for (let i = 0; i < samples; i++) {
    const key = draw();
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  expect(counts.size).toBe(categories);
  const expected = samples / categories;
  return [...counts.values()].reduce((sum, count) => sum + (count - expected) ** 2 / expected, 0);
}

describe('minimumParticipants', () => {
  it('pide dos dedos, o tantos como equipos', () => {
    expect(minimumParticipants({ kind: 'winner' })).toBe(2);
    expect(minimumParticipants({ kind: 'order' })).toBe(2);
    expect(teamCounts.map((teams) => minimumParticipants({ kind: 'teams', teams }))).toEqual([
      2, 3, 4,
    ]);
  });
});

describe('resolveSelection', () => {
  const rules: readonly SelectionRule[] = [
    { kind: 'winner' },
    { kind: 'order' },
    ...teamCounts.map((teams): SelectionRule => ({ kind: 'teams', teams })),
  ];

  it.each(rules)('rechaza un grupo por debajo del mínimo: %j', (rule) => {
    const tooFew = fingers(minimumParticipants(rule) - 1);
    expect(() => resolveSelection(rule, tooFew)).toThrow(RangeError);
    expect(() => resolveSelection(rule, [])).toThrow(RangeError);
  });

  it.each(rules)('resuelve con el mínimo justo y con el azar en sus extremos: %j', (rule) => {
    const group = Object.freeze(fingers(minimumParticipants(rule)));
    for (const random of [() => 0, () => almostOne]) {
      expect(resolveSelection(rule, group, random).kind).toBe(rule.kind);
    }
  });

  it('elige un solo ganador entre los presentes, aunque sus números no sean contiguos', () => {
    const group = [3, 7, 12];
    const pick = (random: () => number) => resolveSelection({ kind: 'winner' }, group, random);
    expect(pick(() => 0)).toEqual({ kind: 'winner', winner: 3 });
    expect(pick(() => almostOne)).toEqual({ kind: 'winner', winner: 12 });
  });

  it('da a los 10 dedos la misma probabilidad de ganar', () => {
    const random = seededRandom(2024);
    const group = fingers(10);
    const statistic = chiSquare(50_000, 10, () => {
      const outcome = resolveSelection({ kind: 'winner' }, group, random);
      return outcome.kind === 'winner' ? String(outcome.winner) : 'otro';
    });
    expect(statistic).toBeLessThan(critical[9]);
  });

  it('ordena a todos una sola vez', () => {
    const outcome = resolveSelection({ kind: 'order' }, fingers(10), seededRandom(3));
    expect(outcome.kind === 'order' && [...outcome.order].sort((a, b) => a - b)).toEqual(
      fingers(10),
    );
  });

  it('hace equiprobable cada orden posible', () => {
    const random = seededRandom(99);
    const group = fingers(4);
    const statistic = chiSquare(48_000, 24, () => {
      const outcome = resolveSelection({ kind: 'order' }, group, random);
      return outcome.kind === 'order' ? outcome.order.join('') : 'otro';
    });
    expect(statistic).toBeLessThan(critical[23]);
  });
});

describe('splitIntoTeams', () => {
  it('coloca a todos una vez, con tamaños que difieren como mucho en uno', () => {
    const random = seededRandom(11);
    for (const teamCount of teamCounts) {
      for (let size = teamCount; size <= 10; size++) {
        const group = Object.freeze(fingers(size));
        const teams = splitIntoTeams(group, teamCount, random);
        const sizes = teams.map((team) => team.length);
        expect(teams).toHaveLength(teamCount);
        expect(teams.flat().sort((a, b) => a - b)).toEqual(group);
        expect(Math.max(...sizes) - Math.min(...sizes)).toBeLessThanOrEqual(1);
      }
    }
  });

  it('reparte los sobrantes entre los equipos por igual', () => {
    const random = seededRandom(5);
    const group = fingers(5);
    // Cinco en tres equipos: dos equipos de dos y uno de uno, que puede ser cualquiera.
    const statistic = chiSquare(30_000, 3, () =>
      splitIntoTeams(group, 3, random)
        .map((team) => team.length)
        .join(''),
    );
    expect(statistic).toBeLessThan(critical[2]);
  });

  it('hace equiprobable cada reparto posible', () => {
    const random = seededRandom(17);
    const group = fingers(3);
    // Tres en dos equipos: quién se queda solo (3) y en qué equipo (2).
    const statistic = chiSquare(30_000, 6, () =>
      splitIntoTeams(group, 2, random)
        .map((team) => [...team].sort().join(''))
        .join('|'),
    );
    expect(statistic).toBeLessThan(critical[5]);
  });
});
