import type { PropsWithChildren } from 'react';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Screen } from '@/shared/components/layout/Screen';
import { Button, Text } from '@/shared/components/ui';
import { useTheme } from '@/theme';

const TOTAL_STEPS = 4;

export interface WizardScaffoldProps {
  step: 1 | 2 | 3 | 4;
  title: string;
  hint?: string;
  ctaLabel: string;
  ctaDisabled?: boolean;
  ctaLoading?: boolean;
  onNext: () => void;
  onSkip?: () => void;
  skipLabel?: string;
}

/** Shared onboarding chrome: progress dots, title, pinned bottom CTA. */
export function WizardScaffold({
  step,
  title,
  hint,
  ctaLabel,
  ctaDisabled,
  ctaLoading,
  onNext,
  onSkip,
  skipLabel,
  children,
}: PropsWithChildren<WizardScaffoldProps>) {
  const { colors, spacing, radius } = useTheme();
  const insets = useSafeAreaInsets();

  return (
    <View style={{ flex: 1, backgroundColor: colors.bgCanvas }}>
      <Screen scroll={false} style={{ paddingTop: insets.top + spacing.md, gap: spacing.md }}>
        <View style={{ flexDirection: 'row', gap: spacing.xxs }}>
          {Array.from({ length: TOTAL_STEPS }).map((_, i) => (
            <View
              key={i}
              style={{
                flex: 1,
                height: 4,
                borderRadius: radius.full,
                backgroundColor: i < step ? colors.primary : colors.borderSubtle,
              }}
            />
          ))}
        </View>
        <View style={{ gap: spacing.xxs }}>
          <Text variant="title1">{title}</Text>
          {hint ? (
            <Text variant="callout" color="textSecondary">
              {hint}
            </Text>
          ) : null}
        </View>
        <View style={{ flex: 1 }}>{children}</View>
        <View style={{ gap: spacing.xs, paddingBottom: spacing.xs }}>
          <Button
            label={ctaLabel}
            size="lg"
            fullWidth
            disabled={ctaDisabled}
            loading={ctaLoading}
            onPress={onNext}
          />
          {onSkip && skipLabel ? (
            <Button label={skipLabel} variant="ghost" fullWidth onPress={onSkip} />
          ) : null}
        </View>
      </Screen>
    </View>
  );
}
