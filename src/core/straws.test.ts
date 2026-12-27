import {
  clampStrawsConfig,
  createStrawsRound,
  drawnStraws,
  drawStraw,
  isStrawsRoundOver,
  remainingStraws,
  type StrawsRound,
} from '@/core/straws';
import { seededRandom } from '@/core/test-utils';

const countPunished = ({ straws }: StrawsRound) =>
  straws.filter(({ outcome }) => outcome === 'punished').length;

const indexesOf = ({ straws }: StrawsRound, wanted: string) =>
  straws.flatMap(({ outcome }, i) => (outcome === wanted ? [i] : []));

describe('createStrawsRound', () => {
  it('reparte los castigos pedidos en cualquier configuración válida, con todas dentro', () => {
    const random = seededRandom(3);
    for (let participants = 2; participants <= 30; participants++) {
      for (let punished = 1; punished < participants; punished++) {
        const round = createStrawsRound({ participants, punished }, random);
        expect(round.straws).toHaveLength(participants);
        expect(countPunished(round)).toBe(punished);
        expect(remainingStraws(round)).toEqual({ punished, safe: participants - punished });
        expect(isStrawsRoundOver(round)).toBe(false);
      }
    }
  });

  it.each([
    [1, 1],
    [31, 1],
    [2.5, 1],
    [NaN, 1],
    [6, 0],
    [6, 6],
    [6, 1.5],
  ])('rechaza %p participantes con %p castigados', (participants, punished) => {
    expect(() => createStrawsRound({ participants, punished })).toThrow(RangeError);
  });

  it('da a cada posición la misma probabilidad de castigo', () => {
    const rounds = 60_000;
    const participants = 6;
    const random = seededRandom(2026);
    const counts = Array.from({ length: participants }, () => 0);
    for (let i = 0; i < rounds; i++) {
      const [index = -1] = indexesOf(
        createStrawsRound({ participants, punished: 1 }, random),
        'punished',
      );
      counts[index] = (counts[index] ?? 0) + 1;
    }
    const expected = rounds / participants;
    const chiSquare = counts.reduce((sum, count) => sum + (count - expected) ** 2 / expected, 0);
    // Valor crítico de chi cuadrado para 5 grados de libertad y p = 0.001.
    expect(chiSquare).toBeLessThan(20.52);
  });

  it('con varios castigos, cada combinación de posiciones es igual de probable', () => {
    const rounds = 60_000;
    const random = seededRandom(99);
    const counts = new Map<string, number>();
    for (let i = 0; i < rounds; i++) {
      const round = createStrawsRound({ participants: 5, punished: 2 }, random);
      const key = indexesOf(round, 'punished').join();
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    const expected = rounds / 10;
    const chiSquare = [...counts.values()].reduce(
      (sum, count) => sum + (count - expected) ** 2 / expected,
      0,
    );
    expect(counts.size).toBe(10);
    // Valor crítico para 9 grados de libertad y p = 0.001.
    expect(chiSquare).toBeLessThan(27.88);
  });
});

describe('drawStraw', () => {
  const round = createStrawsRound({ participants: 6, punished: 2 }, seededRandom(5));
  const [firstPunished = -1, secondPunished = -1] = indexesOf(round, 'punished');
  const [firstSafe = -1] = indexesOf(round, 'safe');

  it('descubre solo la elegida, sin cambiar el reparto ni la ronda original', () => {
    const next = drawStraw(round, firstSafe);
    expect(next.straws.map(({ outcome }) => outcome)).toEqual(
      round.straws.map(({ outcome }) => outcome),
    );
    expect(next.straws.flatMap(({ drawn }, i) => (drawn ? [i] : []))).toEqual([firstSafe]);
    expect(remainingStraws(next)).toEqual({ safe: 3, punished: 2 });
    expect(drawnStraws(next)).toBe(1);
    expect(drawnStraws(round)).toBe(0);
  });

  it('sacar dos veces la misma no cambia nada', () => {
    const once = drawStraw(round, firstPunished);
    expect(drawStraw(once, firstPunished)).toBe(once);
  });

  it.each([-1, 6, 0.5, NaN])('ignora la posición inexistente %p', (index) => {
    expect(drawStraw(round, index)).toBe(round);
  });

  it('acaba al salir el último castigo y ya no admite más', () => {
    const almost = drawStraw(round, firstPunished);
    expect(isStrawsRoundOver(almost)).toBe(false);
    const over = drawStraw(almost, secondPunished);
    expect(isStrawsRoundOver(over)).toBe(true);
    expect(drawStraw(over, firstSafe)).toBe(over);
  });

  it('si el último castigo sale al final, se han sacado todas', () => {
    let current = round;
    for (const index of [...indexesOf(round, 'safe'), firstPunished, secondPunished]) {
      expect(isStrawsRoundOver(current)).toBe(false);
      current = drawStraw(current, index);
    }
    expect(isStrawsRoundOver(current)).toBe(true);
    expect(drawnStraws(current)).toBe(6);
  });
});

describe('clampStrawsConfig', () => {
  it.each([
    [
      { participants: 6, punished: 1 },
      { participants: 6, punished: 1 },
    ],
    [
      { participants: 1, punished: 1 },
      { participants: 2, punished: 1 },
    ],
    [
      { participants: 31, punished: 0 },
      { participants: 30, punished: 1 },
    ],
    [
      { participants: 4, punished: 5 },
      { participants: 4, punished: 3 },
    ],
  ])('%p pasa a %p', (config, expected) => {
    expect(clampStrawsConfig(config)).toEqual(expected);
  });
});
