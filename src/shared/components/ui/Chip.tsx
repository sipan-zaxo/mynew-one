import type { ReactNode } from 'react';

import { useTheme } from '@/theme';

import { PressableScale } from './PressableScale';
import { Text } from './Text';

export interface ChipProps {
  label: string;
  selected?: boolean;
  onPress?: () => void;
  leftIcon?: ReactNode;
}

export function Chip({ label, selected = false, onPress, leftIcon }: ChipProps) {
  const { colors, radius, spacing } = useTheme();

  return (
    <PressableScale
      onPress={onPress}
      disabled={!onPress}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: spacing.xxs,
        paddingHorizontal: spacing.sm,
        height: 36,
        borderRadius: radius.full,
        borderWidth: 1.5,
        borderColor: selected ? colors.primary : colors.borderSubtle,
        backgroundColor: selected ? colors.primaryTint : colors.bgSurface,
      }}
    >
      {leftIcon}
      <Text variant="subhead" color={selected ? 'primaryText' : 'textSecondary'}>
        {label}
      </Text>
    </PressableScale>
  );
}
