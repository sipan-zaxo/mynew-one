import { Text as RNText, type TextProps as RNTextProps, type TextStyle } from 'react-native';

import { useTheme, type ThemeColors, type TypeVariant } from '@/theme';

type ColorToken = keyof Pick<
  ThemeColors,
  | 'textPrimary'
  | 'textSecondary'
  | 'textTertiary'
  | 'textInverse'
  | 'primary'
  | 'primaryText'
  | 'success'
  | 'warning'
  | 'danger'
  | 'info'
  | 'streak'
  | 'xp'
>;

export interface TextProps extends RNTextProps {
  variant?: TypeVariant;
  color?: ColorToken;
  align?: TextStyle['textAlign'];
  /** Tabular numerals — GPA, timers, counters. */
  tabular?: boolean;
}

const FONT_BY_WEIGHT: Record<string, string> = {
  '400': 'Inter_400Regular',
  '500': 'Inter_500Medium',
  '600': 'Inter_600SemiBold',
  '700': 'Inter_700Bold',
  '800': 'Inter_800ExtraBold',
};

export function Text({
  variant = 'body',
  color = 'textPrimary',
  align,
  tabular,
  style,
  ...rest
}: TextProps) {
  const { colors, typography } = useTheme();
  const spec = typography[variant];

  return (
    <RNText
      style={[
        {
          fontSize: spec.fontSize,
          lineHeight: spec.lineHeight,
          fontFamily: variant === 'mono' ? undefined : FONT_BY_WEIGHT[spec.fontWeight],
          fontWeight: spec.fontWeight,
          letterSpacing: spec.letterSpacing,
          color: colors[color],
          textAlign: align,
          ...(tabular ? { fontVariant: ['tabular-nums'] as const } : null),
        },
        style,
      ]}
      {...rest}
    />
  );
}
