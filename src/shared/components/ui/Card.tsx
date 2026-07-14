import type { PropsWithChildren } from 'react';
import { View, type ViewProps, type ViewStyle } from 'react-native';

import { useTheme } from '@/theme';

import { PressableScale, type PressableScaleProps } from './PressableScale';

type CardVariant = 'flat' | 'elevated' | 'outlined';

export interface CardProps extends ViewProps {
  variant?: CardVariant;
  /** Renders as a PressableScale when provided. */
  onPress?: PressableScaleProps['onPress'];
  padded?: boolean;
}

export function Card({
  variant = 'elevated',
  onPress,
  padded = true,
  style,
  children,
  ...rest
}: PropsWithChildren<CardProps>) {
  const { colors, radius, spacing, elevation, isDark } = useTheme();

  const base: ViewStyle = {
    backgroundColor: colors.bgSurface,
    borderRadius: radius.md,
    padding: padded ? spacing.md : 0,
    // Dark mode: shadows don't read — a subtle border carries the elevation instead.
    ...(variant === 'elevated' && !isDark ? elevation.e1 : null),
    ...(variant === 'elevated' && isDark
      ? { borderWidth: 1, borderColor: colors.borderSubtle }
      : null),
    ...(variant === 'outlined' ? { borderWidth: 1, borderColor: colors.borderSubtle } : null),
  };

  if (onPress) {
    return (
      <PressableScale onPress={onPress} style={[base, style as ViewStyle]} {...rest}>
        {children}
      </PressableScale>
    );
  }

  return (
    <View style={[base, style]} {...rest}>
      {children}
    </View>
  );
}
