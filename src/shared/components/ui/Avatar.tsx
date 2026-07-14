import { Image } from 'expo-image';
import { View } from 'react-native';

import { brandGradient, useTheme } from '@/theme';
import { LinearGradient } from 'expo-linear-gradient';

import { Text } from './Text';

export interface AvatarProps {
  uri?: string | null;
  name: string;
  size?: 24 | 32 | 40 | 48 | 64 | 96;
  /** Shows the gamification level ring around the avatar. */
  showRing?: boolean;
}

function initials(name: string): string {
  const parts = name.trim().split(/\s+/);
  return ((parts[0]?.[0] ?? '') + (parts[1]?.[0] ?? '')).toUpperCase() || '?';
}

export function Avatar({ uri, name, size = 40, showRing = false }: AvatarProps) {
  const { colors } = useTheme();
  const ringWidth = showRing ? Math.max(2, size / 20) : 0;
  const inner = size - ringWidth * 4;

  const core = uri ? (
    <Image
      source={{ uri }}
      style={{ width: inner, height: inner, borderRadius: inner / 2 }}
      contentFit="cover"
      transition={150}
      accessibilityLabel={name}
    />
  ) : (
    <LinearGradient
      colors={[...brandGradient]}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={{
        width: inner,
        height: inner,
        borderRadius: inner / 2,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Text
        variant={size >= 64 ? 'title2' : size >= 40 ? 'headline' : 'caption'}
        color="textInverse"
      >
        {initials(name)}
      </Text>
    </LinearGradient>
  );

  if (!showRing) return core;

  return (
    <LinearGradient
      colors={[...brandGradient]}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <View
        style={{
          width: size - ringWidth * 2,
          height: size - ringWidth * 2,
          borderRadius: (size - ringWidth * 2) / 2,
          backgroundColor: colors.bgSurface,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        {core}
      </View>
    </LinearGradient>
  );
}
