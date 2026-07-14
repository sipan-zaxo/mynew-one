import type { PropsWithChildren } from 'react';
import { RefreshControl, ScrollView, View, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useTheme } from '@/theme';

export interface ScreenProps {
  /** Scrollable content (default) or a fixed container for list-driven screens. */
  scroll?: boolean;
  /** Apply horizontal gutter padding. */
  padded?: boolean;
  refreshing?: boolean;
  onRefresh?: () => void;
  style?: ViewStyle;
  /** Extra bottom inset, e.g. above a floating tab bar. */
  bottomInset?: number;
}

export function Screen({
  scroll = true,
  padded = true,
  refreshing = false,
  onRefresh,
  style,
  bottomInset = 0,
  children,
}: PropsWithChildren<ScreenProps>) {
  const { colors, spacing } = useTheme();
  const insets = useSafeAreaInsets();

  const base: ViewStyle = {
    flex: 1,
    backgroundColor: colors.bgCanvas,
  };

  const contentPadding: ViewStyle = {
    paddingHorizontal: padded ? spacing.gutter : 0,
    paddingBottom: insets.bottom + bottomInset + spacing.lg,
  };

  if (!scroll) {
    return <View style={[base, contentPadding, style]}>{children}</View>;
  }

  return (
    <ScrollView
      style={base}
      contentContainerStyle={[contentPadding, style]}
      showsVerticalScrollIndicator={false}
      refreshControl={
        onRefresh ? (
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary} />
        ) : undefined
      }
      keyboardShouldPersistTaps="handled"
    >
      {children}
    </ScrollView>
  );
}
