import { useEffect } from 'react';
import { View, type DimensionValue } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';

import { useTheme } from '@/theme';

export interface SkeletonProps {
  width?: DimensionValue;
  height?: number;
  /** Defaults to a small radius; pass 9999 for circles/avatars. */
  borderRadius?: number;
}

/** Shimmering placeholder block. Compose into per-screen skeleton layouts. */
export function Skeleton({ width = '100%', height = 16, borderRadius }: SkeletonProps) {
  const { colors, radius } = useTheme();
  const opacity = useSharedValue(0.6);

  useEffect(() => {
    opacity.value = withRepeat(withTiming(1, { duration: 600 }), -1, true);
  }, [opacity]);

  const style = useAnimatedStyle(() => ({ opacity: opacity.value }));

  return (
    <Animated.View
      style={[
        style,
        {
          width,
          height,
          borderRadius: borderRadius ?? radius.xs,
          backgroundColor: colors.skeleton,
        },
      ]}
    />
  );
}

/** Row of skeletons approximating a list item — avatar + two lines. */
export function SkeletonRow() {
  const { spacing } = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
      <Skeleton width={44} height={44} borderRadius={9999} />
      <View style={{ flex: 1, gap: spacing.xs }}>
        <Skeleton width="70%" height={14} />
        <Skeleton width="45%" height={12} />
      </View>
    </View>
  );
}
