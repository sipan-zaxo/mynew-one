import { LinearGradient } from 'expo-linear-gradient';
import { GraduationCap } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Screen } from '@/shared/components/layout/Screen';
import { Button, Text } from '@/shared/components/ui';
import { brandGradient, useTheme } from '@/theme';

/** Phase 0 shell — auth wiring lands in Phase 1. */
export default function WelcomeScreen() {
  const { t } = useTranslation();
  const { spacing, radius } = useTheme();
  const insets = useSafeAreaInsets();

  return (
    <Screen scroll={false} style={{ justifyContent: 'space-between' }}>
      <View style={{ alignItems: 'center', gap: spacing.md, paddingTop: insets.top + 96 }}>
        <LinearGradient
          colors={[...brandGradient]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={{
            width: 96,
            height: 96,
            borderRadius: radius.xl,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <GraduationCap size={48} color="#FFFFFF" strokeWidth={1.75} />
        </LinearGradient>
        <Text variant="display" align="center">
          {t('common.appName')}
        </Text>
        <Text variant="body" color="textSecondary" align="center">
          {t('auth.welcomeTitle')}
        </Text>
      </View>

      <View style={{ gap: spacing.sm }}>
        <Button label={t('auth.register')} variant="gradient" size="lg" fullWidth />
        <Button label={t('auth.login')} variant="secondary" size="lg" fullWidth />
        <Button label={t('auth.continueAsGuest')} variant="ghost" size="md" fullWidth />
      </View>
    </Screen>
  );
}
