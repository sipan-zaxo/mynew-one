import { View } from 'react-native';

import { useTheme, type ThemeColors } from '@/theme';

import { Text } from './Text';

type BadgeTone = 'primary' | 'success' | 'warning' | 'danger' | 'neutral';

export interface BadgeProps {
  label: string;
  tone?: BadgeTone;
}

export function Badge({ label, tone = 'primary' }: BadgeProps) {
  const { colors, radius, spacing } = useTheme();

  const toneStyles: Record<BadgeTone, { bg: string; fg: keyof ThemeColors }> = {
    primary: { bg: colors.primaryTint, fg: 'primaryText' },
    success: { bg: 'rgba(16, 185, 129, 0.14)', fg: 'success' },
    warning: { bg: 'rgba(245, 158, 11, 0.14)', fg: 'warning' },
    danger: { bg: 'rgba(239, 68, 68, 0.14)', fg: 'danger' },
    neutral: { bg: colors.bgSunken, fg: 'textSecondary' },
  };
  const t = toneStyles[tone];

  return (
    <View
      style={{
        backgroundColor: t.bg,
        borderRadius: radius.full,
        paddingHorizontal: spacing.xs,
        paddingVertical: 3,
        alignSelf: 'flex-start',
      }}
    >
      <Text variant="caption" color={t.fg as never}>
        {label}
      </Text>
    </View>
  );
}
