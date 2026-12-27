import { Text as NativeText, type TextProps as NativeTextProps } from 'react-native';

import { colors, typography, type TypographyVariant } from '@/theme';

const tones = {
  primary: colors.text,
  secondary: colors.textSecondary,
  onAccent: colors.onAccent,
} as const;

/** Los tamaños de impacto ya son enormes: se limitan para que el resultado quepa. */
const maxFontScale: Partial<Record<TypographyVariant, number>> = {
  hero: 1.2,
  display: 1.4,
  title: 1.6,
};

export interface TextProps extends NativeTextProps {
  variant?: TypographyVariant;
  tone?: keyof typeof tones;
}

export function Text({ variant = 'body', tone = 'primary', style, ...props }: TextProps) {
  return (
    <NativeText
      maxFontSizeMultiplier={maxFontScale[variant]}
      style={[typography[variant], { color: tones[tone] }, style]}
      {...props}
    />
  );
}
