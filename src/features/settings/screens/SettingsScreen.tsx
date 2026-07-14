import { useMutation } from '@tanstack/react-query';
import Constants from 'expo-constants';
import { LogOut, Moon, Globe } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { authRepository, useAuthStore } from '@/features/auth';
import {
  changeLanguage,
  LANGUAGE_META,
  SUPPORTED_LANGUAGES,
  type AppLanguage,
} from '@/lib/i18n';
import { AuthScaffold } from '@/features/auth/components/AuthScaffold';
import { Button, Card, Chip, Text } from '@/shared/components/ui';
import { toast } from '@/shared/store/ui.store';
import { useTheme, useThemeStore, type ThemePreference } from '@/theme';

export function SettingsScreen() {
  const { t, i18n } = useTranslation();
  const { colors, spacing } = useTheme();
  const preference = useThemeStore((s) => s.preference);
  const setPreference = useThemeStore((s) => s.setPreference);
  const status = useAuthStore((s) => s.status);

  const handleLanguage = async (language: AppLanguage) => {
    const { needsReload } = await changeLanguage(language);
    if (needsReload) toast.info(t('settings.restartForRtl'));
  };

  const signOut = useMutation({
    mutationFn: () => authRepository.signOut(),
    onError: () => toast.error(t('errors.generic')),
  });

  return (
    <AuthScaffold title={t('settings.title')}>
      <View style={{ gap: spacing.lg }}>
        <Card style={{ gap: spacing.sm }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs }}>
            <Moon size={18} color={colors.textSecondary} strokeWidth={1.75} />
            <Text variant="title3">{t('settings.appearance')}</Text>
          </View>
          <View style={{ flexDirection: 'row', gap: spacing.xs }}>
            {(['system', 'light', 'dark'] as ThemePreference[]).map((p) => (
              <Chip
                key={p}
                label={t(`settings.theme.${p}`)}
                selected={preference === p}
                onPress={() => setPreference(p)}
              />
            ))}
          </View>
        </Card>

        <Card style={{ gap: spacing.sm }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs }}>
            <Globe size={18} color={colors.textSecondary} strokeWidth={1.75} />
            <Text variant="title3">{t('settings.language')}</Text>
          </View>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs }}>
            {SUPPORTED_LANGUAGES.map((lang) => (
              <Chip
                key={lang}
                label={LANGUAGE_META[lang].native}
                selected={i18n.language === lang}
                onPress={() => void handleLanguage(lang)}
              />
            ))}
          </View>
        </Card>

        {status !== 'signedOut' ? (
          <Button
            label={t(status === 'guest' ? 'settings.exitGuest' : 'settings.signOut')}
            variant="danger"
            fullWidth
            loading={signOut.isPending}
            leftIcon={<LogOut size={18} color={colors.textInverse} />}
            onPress={() => signOut.mutate()}
          />
        ) : null}

        <Text variant="footnote" color="textTertiary" align="center">
          UniHub v{Constants.expoConfig?.version ?? '1.0.0'}
        </Text>
      </View>
    </AuthScaffold>
  );
}
