import {
  Inter_400Regular,
  Inter_500Medium,
  Inter_600SemiBold,
  Inter_700Bold,
  Inter_800ExtraBold,
  useFonts,
} from '@expo-google-fonts/inter';
import { QueryClientProvider } from '@tanstack/react-query';
import { SplashScreen, Stack, useRouter, useSegments } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { initSession, useAuthStore } from '@/features/auth';
import { initI18n, restorePersistedLanguage } from '@/lib/i18n';
import { queryClient } from '@/lib/query/queryClient';
import { ToastHost } from '@/shared/components/feedback/ToastHost';
import { ThemeProvider, useTheme } from '@/theme';

import '@/global.css';

SplashScreen.preventAutoHideAsync();

initI18n();

/** Redirects whenever auth status and the active route zone disagree. */
function useAuthGate() {
  const status = useAuthStore((s) => s.status);
  const segments = useSegments();
  const router = useRouter();

  useEffect(() => {
    if (status === 'loading') return;

    const zone = segments[0] ?? '(tabs)'; // initial route resolves to the first Stack screen
    // Routes outside the three auth zones (gallery, settings, edit-profile…) are never redirected.
    if (!['(auth)', '(onboarding)', '(tabs)'].includes(zone)) return;

    const target =
      status === 'signedOut'
        ? '(auth)'
        : status === 'needsOnboarding'
          ? '(onboarding)'
          : '(tabs)';

    if (zone !== target) {
      router.replace(
        target === '(auth)'
          ? '/welcome'
          : target === '(onboarding)'
            ? '/university'
            : '/',
      );
    }
  }, [status, segments, router]);

  return status;
}

function RootNavigator() {
  const { colors, isDark } = useTheme();
  const status = useAuthGate();

  useEffect(() => {
    if (status !== 'loading') SplashScreen.hideAsync();
  }, [status]);

  return (
    <>
      <StatusBar style={isDark ? 'light' : 'dark'} />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: colors.bgCanvas },
          animation: 'slide_from_right',
        }}
      >
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="(auth)" />
        <Stack.Screen name="(onboarding)" />
        <Stack.Screen name="gallery" options={{ presentation: 'modal' }} />
        <Stack.Screen name="settings" />
        <Stack.Screen name="edit-profile" options={{ presentation: 'modal' }} />
      </Stack>
      <ToastHost />
    </>
  );
}

export default function RootLayout() {
  const [fontsLoaded] = useFonts({
    Inter_400Regular,
    Inter_500Medium,
    Inter_600SemiBold,
    Inter_700Bold,
    Inter_800ExtraBold,
  });
  useEffect(() => {
    void restorePersistedLanguage();
    return initSession();
  }, []);

  if (!fontsLoaded) return null;

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <QueryClientProvider client={queryClient}>
          <ThemeProvider>
            <RootNavigator />
          </ThemeProvider>
        </QueryClientProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
