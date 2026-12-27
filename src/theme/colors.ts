/** Paleta única de la app. Los contrastes medidos están en DESIGN_PRINCIPLES.md. */
export const colors = {
  background: '#07070C',
  surface: '#14141C',
  surfaceRaised: '#22222E',
  border: '#6E6E80',
  text: '#F5F5F7',
  textSecondary: '#A9A9B8',
  /** Texto e iconos sobre cualquier acento, color de participante o estado. */
  onAccent: '#07070C',
  win: '#3DF5A0',
  lose: '#FF6259',
} as const;

export const modeAccents = {
  touch: '#C6FF3D',
  wheel: '#FF4F8B',
  straws: '#FFB224',
  dice: '#3DDCFF',
} as const;

/**
 * Colores de participante y de porción de ruleta, en orden de asignación.
 * No bastan para identificar a nadie: acompáñalos siempre de un número, forma o texto.
 */
export const participantColors = [
  '#C6FF3D',
  '#FF4F8B',
  '#3DDCFF',
  '#FF8A1F',
  '#9D7BFF',
  '#FFE24A',
  '#12C98A',
  '#4C82FF',
  '#F5F5F7',
  '#F5372E',
  '#F28CFF',
  '#B98A5E',
] as const;

export function participantColor(index: number): string {
  return participantColors[index % participantColors.length] ?? participantColors[0];
}

export type TeamShape = 'circle' | 'triangle' | 'square' | 'diamond';

export interface TeamIdentity {
  readonly label: string;
  readonly color: string;
  readonly shape: TeamShape;
}

/** Cada equipo se reconoce por letra y forma además de por color. */
export const teamIdentities: readonly TeamIdentity[] = [
  { label: 'A', color: participantColors[0], shape: 'circle' },
  { label: 'B', color: participantColors[1], shape: 'triangle' },
  { label: 'C', color: participantColors[2], shape: 'square' },
  { label: 'D', color: participantColors[3], shape: 'diamond' },
];
