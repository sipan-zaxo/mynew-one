import { LinearGradient } from 'expo-linear-gradient';
import type { ReactNode } from 'react';
import { ActivityIndicator, StyleSheet, View, type ViewStyle } from 'react-native';

import { brandGradient, minTouchTarget, useTheme } from '@/theme';

import { PressableScale, type PressableScaleProps } from './PressableScale';
import { Text } from './Text';

type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'gradient';
type ButtonSize = 'sm' | 'md' | 'lg';

export interface ButtonProps extends Omit<PressableScaleProps, 'children'> {
  label: string;
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  leftIcon?: ReactNode;
  rightIcon?: ReactNode;
  fullWidth?: boolean;
}

const SIZE_SPECS: Record<ButtonSize, { height: number; paddingH: number; gap: number }> = {
  sm: { height: 36, paddingH: 14, gap: 6 },
  md: { height: 48, paddingH: 20, gap: 8 },
  lg: { height: 56, paddingH: 24, gap: 8 },
};

export function Button({
  label,
  variant = 'primary',
  size = 'md',
  loading = false,
  leftIcon,
  rightIcon,
  fullWidth = false,
  disabled,
  style,
  ...rest
}: ButtonProps) {
  const { colors, radius } = useTheme();
  const spec = SIZE_SPECS[size];
  const isDisabled = disabled || loading;

  const containerBySide: Record<Exclude<ButtonVariant, 'gradient'>, ViewStyle> = {
    primary: { backgroundColor: colors.primary },
    secondary: {
      backgroundColor: colors.primaryTint,
      borderWidth: 1,
      borderColor: colors.primaryTintBorder,
    },
    ghost: { backgroundColor: 'transparent' },
    danger: { backgroundColor: colors.danger },
  };

  const labelColor =
    variant === 'primary' || variant === 'danger' || variant === 'gradient'
      ? ('textInverse' as const)
      : ('primaryText' as const);

  const content = (
    <View style={[styles.row, { gap: spec.gap, paddingHorizontal: spec.paddingH }]}>
      {loading ? (
        <ActivityIndicator
          size="small"
          color={labelColor === 'textInverse' ? colors.textInverse : colors.primaryText}
        />
      ) : (
        <>
          {leftIcon}
          <Text
            variant={size === 'sm' ? 'subhead' : 'headline'}
            color={variant === 'gradient' ? 'textInverse' : labelColor}
            numberOfLines={1}
          >
            {label}
          </Text>
          {rightIcon}
        </>
      )}
    </View>
  );

  const baseStyle: ViewStyle = {
    height: Math.max(spec.height, size === 'sm' ? 36 : minTouchTarget),
    borderRadius: radius.md,
    overflow: 'hidden',
    opacity: isDisabled ? 0.5 : 1,
    alignSelf: fullWidth ? 'stretch' : 'auto',
  };

  return (
    <PressableScale
      accessibilityState={{ disabled: isDisabled, busy: loading }}
      accessibilityLabel={label}
      disabled={isDisabled}
      style={[baseStyle, variant !== 'gradient' && containerBySide[variant], style as ViewStyle]}
      {...rest}
    >
      {variant === 'gradient' ? (
        <LinearGradient
          colors={[...brandGradient]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.fill}
        >
          {content}
        </LinearGradient>
      ) : (
        <View style={styles.fill}>{content}</View>
      )}
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center' },
});
