import type { TextStyle } from 'react-native';

/** Fuente del sistema: arranque sin carga y escalado de accesibilidad de serie. */
export const typography = {
  /** El resultado: un número, un nombre corto, una cara de moneda. */
  hero: { fontSize: 88, lineHeight: 92, fontWeight: '900', letterSpacing: -3 },
  display: { fontSize: 44, lineHeight: 48, fontWeight: '900', letterSpacing: -1.2 },
  title: { fontSize: 24, lineHeight: 30, fontWeight: '800', letterSpacing: -0.4 },
  label: { fontSize: 17, lineHeight: 22, fontWeight: '700' },
  body: { fontSize: 17, lineHeight: 24, fontWeight: '400' },
  caption: { fontSize: 14, lineHeight: 19, fontWeight: '500' },
} as const satisfies Record<string, TextStyle>;

export type TypographyVariant = keyof typeof typography;
