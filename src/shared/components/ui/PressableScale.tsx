import * as Haptics from 'expo-haptics';
import { Pressable, type PressableProps } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';

import { motion } from '@/theme';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

export interface PressableScaleProps extends PressableProps {
  /** Scale applied while pressed. Defaults to the design-system press scale. */
  pressScale?: number;
  haptic?: boolean;
}

/**
 * Standard pressable: scales to 0.97 with a spring and fires light haptic feedback.
 * Every tappable surface in the app builds on this for a consistent feel.
 */
export function PressableScale({
  pressScale = motion.pressScale,
  haptic = true,
  onPressIn,
  onPressOut,
  onPress,
  style,
  disabled,
  ...rest
}: PressableScaleProps) {
  const scale = useSharedValue(1);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  return (
    <AnimatedPressable
      accessibilityRole="button"
      disabled={disabled}
      onPressIn={(e) => {
        // Reanimated shared values are mutated by design; the compiler-aware
        // immutability rule doesn't model them.
        // eslint-disable-next-line react-hooks/immutability
        scale.value = withTiming(pressScale, { duration: motion.duration.fast });
        onPressIn?.(e);
      }}
      onPressOut={(e) => {
        // eslint-disable-next-line react-hooks/immutability
        scale.value = withSpring(1, motion.spring.standard);
        onPressOut?.(e);
      }}
      onPress={(e) => {
        if (haptic) void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        onPress?.(e);
      }}
      style={[animatedStyle, typeof style === 'function' ? undefined : style]}
      {...rest}
    />
  );
}
