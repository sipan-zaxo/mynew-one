import { AlertCircle, CheckCircle2, Info } from 'lucide-react-native';
import { useEffect } from 'react';
import { Pressable, View } from 'react-native';
import Animated, { FadeInUp, FadeOutUp } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Text } from '@/shared/components/ui';
import { useUiStore, type ToastKind } from '@/shared/store/ui.store';
import { useTheme } from '@/theme';

const ICONS: Record<ToastKind, typeof CheckCircle2> = {
  success: CheckCircle2,
  error: AlertCircle,
  info: Info,
};

const AUTO_HIDE_MS = 3500;

/** Mounted once at the root. Renders the active toast above everything. */
export function ToastHost() {
  const toast = useUiStore((s) => s.toast);
  const hideToast = useUiStore((s) => s.hideToast);
  const { colors, radius, spacing, elevation, isDark } = useTheme();
  const insets = useSafeAreaInsets();

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(hideToast, AUTO_HIDE_MS);
    return () => clearTimeout(timer);
  }, [toast, hideToast]);

  if (!toast) return null;

  const Icon = ICONS[toast.kind];
  const tone =
    toast.kind === 'success' ? colors.success : toast.kind === 'error' ? colors.danger : colors.info;

  return (
    <View
      pointerEvents="box-none"
      style={{ position: 'absolute', top: insets.top + spacing.xs, left: 0, right: 0, zIndex: 100 }}
    >
      <Animated.View
        key={toast.id}
        entering={FadeInUp.springify().damping(18).stiffness(220)}
        exiting={FadeOutUp.duration(150)}
        style={{ paddingHorizontal: spacing.gutter }}
      >
        <Pressable
          onPress={hideToast}
          accessibilityRole="alert"
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: spacing.xs,
            backgroundColor: colors.bgRaised,
            borderRadius: radius.md,
            paddingHorizontal: spacing.md,
            paddingVertical: spacing.sm,
            borderWidth: 1,
            borderColor: isDark ? colors.borderSubtle : 'transparent',
            ...elevation.e2,
          }}
        >
          <Icon size={20} color={tone} strokeWidth={2} />
          <Text variant="subhead" style={{ flex: 1 }}>
            {toast.message}
          </Text>
        </Pressable>
      </Animated.View>
    </View>
  );
}
