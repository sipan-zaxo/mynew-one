import { Star } from 'lucide-react-native';
import { View } from 'react-native';

import { useTheme } from '@/theme';

import { PressableScale } from './PressableScale';

export interface RatingStarsProps {
  value: number;
  /** Enables input mode. */
  onRate?: (stars: number) => void;
  size?: number;
}

export function RatingStars({ value, onRate, size = 16 }: RatingStarsProps) {
  const { colors, spacing } = useTheme();

  return (
    <View
      style={{ flexDirection: 'row', gap: onRate ? spacing.xs : 2 }}
      accessibilityRole="adjustable"
      accessibilityLabel={`${value} of 5 stars`}
    >
      {[1, 2, 3, 4, 5].map((star) => {
        const filled = star <= Math.round(value);
        const icon = (
          <Star
            size={size}
            color={filled ? colors.xp : colors.borderStrong}
            fill={filled ? colors.xp : 'transparent'}
            strokeWidth={1.5}
          />
        );
        return onRate ? (
          <PressableScale key={star} onPress={() => onRate(star)} accessibilityLabel={`${star} stars`}>
            {icon}
          </PressableScale>
        ) : (
          <View key={star}>{icon}</View>
        );
      })}
    </View>
  );
}
