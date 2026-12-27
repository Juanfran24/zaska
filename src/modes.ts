import { modeAccents } from '@/theme';

export type ModeId = keyof typeof modeAccents;

export interface Mode {
  readonly id: ModeId;
  readonly title: string;
  readonly tagline: string;
  readonly accent: string;
  readonly href: `/${ModeId}`;
}

/** Fuente única de nombre, color y ruta de cada modo. */
export const modes = {
  touch: {
    id: 'touch',
    title: 'Dedos',
    tagline: 'Un dedo por persona. Sale uno.',
    accent: modeAccents.touch,
    href: '/touch',
  },
  wheel: {
    id: 'wheel',
    title: 'Ruleta',
    tagline: 'Tu lista, un giro.',
    accent: modeAccents.wheel,
    href: '/wheel',
  },
  straws: {
    id: 'straws',
    title: 'Pajitas',
    tagline: 'Por turnos. A alguien le toca.',
    accent: modeAccents.straws,
    href: '/straws',
  },
  dice: {
    id: 'dice',
    title: 'Dados',
    tagline: 'Y una moneda, cara o cruz.',
    accent: modeAccents.dice,
    href: '/dice',
  },
} as const satisfies { readonly [Id in ModeId]: Mode & { readonly id: Id } };
