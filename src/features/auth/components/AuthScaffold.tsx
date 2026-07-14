import { router } from 'expo-router';
import { ArrowLeft, ArrowRight } from 'lucide-react-native';
import type { PropsWithChildren } from 'react';
import { I18nManager, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Screen } from '@/shared/components/layout/Screen';
import { PressableScale, Text } from '@/shared/components/ui';
import { minTouchTarget, useTheme } from '@/theme';

export interface AuthScaffoldProps {
  title: string;
  subtitle?: string;
  showBack?: boolean;
}

/** Shared chrome for auth screens: back button, title block, keyboard-safe body. */
export function AuthScaffold({
  title,
  subtitle,
  showBack = true,
  children,
}: PropsWithChildren<AuthScaffoldProps>) {
  const { colors, spacing, radius } = useTheme();
  const insets = useSafeAreaInsets();
  const BackIcon = I18nManager.isRTL ? ArrowRight : ArrowLeft;

  return (
    <Screen>
      <View style={{ paddingTop: insets.top + spacing.sm, gap: spacing.lg }}>
        {showBack && router.canGoBack() ? (
          <PressableScale
            onPress={() => router.back()}
            accessibilityLabel="Back"
            style={{
              width: minTouchTarget,
              height: minTouchTarget,
              borderRadius: radius.sm,
              backgroundColor: colors.bgSurface,
              borderWidth: 1,
              borderColor: colors.borderSubtle,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <BackIcon size={20} color={colors.textPrimary} strokeWidth={2} />
          </PressableScale>
        ) : null}
        <View style={{ gap: spacing.xxs }}>
          <Text variant="title1">{title}</Text>
          {subtitle ? (
            <Text variant="callout" color="textSecondary">
              {subtitle}
            </Text>
          ) : null}
        </View>
        {children}
      </View>
    </Screen>
  );
}
