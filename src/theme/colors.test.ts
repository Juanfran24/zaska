import { colors, modeAccents, participantColor, participantColors, teamIdentities } from './colors';

function luminance(hex: string): number {
  const channel = (start: number) => {
    const value = parseInt(hex.slice(start, start + 2), 16) / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(1) + 0.7152 * channel(3) + 0.0722 * channel(5);
}

function contrast(a: string, b: string): number {
  const first = luminance(a);
  const second = luminance(b);
  return (Math.max(first, second) + 0.05) / (Math.min(first, second) + 0.05);
}

const surfaces = [colors.background, colors.surface, colors.surfaceRaised];
const accents = [...Object.values(modeAccents), colors.win, colors.lose];

describe('contraste WCAG', () => {
  it.each([colors.text, colors.textSecondary, ...accents])(
    '%s se lee como texto normal (AA, 4.5:1) en todas las superficies',
    (color) => {
      for (const surface of surfaces) expect(contrast(color, surface)).toBeGreaterThanOrEqual(4.5);
    },
  );

  it.each([...accents, ...participantColors])('la tinta se lee sobre %s (AA, 4.5:1)', (color) => {
    expect(contrast(colors.onAccent, color)).toBeGreaterThanOrEqual(4.5);
  });

  it('el borde de los controles se distingue en todas las superficies (3:1)', () => {
    for (const surface of surfaces) {
      expect(contrast(colors.border, surface)).toBeGreaterThanOrEqual(3);
    }
  });
});

describe('identidad de participantes y equipos', () => {
  it('no repite colores y recicla la paleta al agotarla', () => {
    expect(new Set(participantColors).size).toBe(participantColors.length);
    expect(participantColor(participantColors.length)).toBe(participantColors[0]);
  });

  it('distingue cada equipo por letra, forma y color', () => {
    for (const key of ['label', 'shape', 'color'] as const) {
      expect(new Set(teamIdentities.map((team) => team[key])).size).toBe(teamIdentities.length);
    }
  });
});
