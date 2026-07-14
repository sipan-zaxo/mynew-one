import { Stack } from 'expo-router';

import { useTheme } from '@/theme';

export default function OnboardingLayout() {
  const { colors } = useTheme();

  return (
    <Stack
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: colors.bgCanvas },
        animation: 'slide_from_right',
        gestureEnabled: false, // wizard controls its own back navigation
      }}
    />
  );
}
