import { useMutation } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';

import { AppError } from '@/lib/errors';
import { Button, Text } from '@/shared/components/ui';
import { toast } from '@/shared/store/ui.store';
import { useTheme } from '@/theme';

import { authRepository } from '../api/auth.repository';
import { AuthScaffold } from '../components/AuthScaffold';
import { OtpInput } from '../components/OtpInput';

const RESEND_COOLDOWN_S = 45;

export function VerifyEmailScreen() {
  const { t } = useTranslation();
  const { spacing } = useTheme();
  const { email } = useLocalSearchParams<{ email: string }>();
  const [code, setCode] = useState('');
  const [cooldown, setCooldown] = useState(RESEND_COOLDOWN_S);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = setTimeout(() => setCooldown((s) => s - 1), 1000);
    return () => clearTimeout(timer);
  }, [cooldown]);

  const verify = useMutation({
    mutationFn: (token: string) => authRepository.verifySignupOtp(email!, token),
    // Success: session activates → root gate routes to onboarding automatically.
    onError: (error) => {
      setCode('');
      toast.error(t(error instanceof AppError ? error.messageKey : 'errors.generic'));
    },
  });

  const resend = useMutation({
    mutationFn: () => authRepository.resendSignupOtp(email!),
    onSuccess: () => {
      setCooldown(RESEND_COOLDOWN_S);
      toast.info(t('auth.codeResent'));
    },
    onError: (error) => {
      toast.error(t(error instanceof AppError ? error.messageKey : 'errors.generic'));
    },
  });

  return (
    <AuthScaffold
      title={t('auth.verifyEmailTitle')}
      subtitle={t('auth.verifyEmailBody', { email: email ?? '' })}
    >
      <View style={{ gap: spacing.lg }}>
        <OtpInput
          value={code}
          onChange={setCode}
          onComplete={(complete) => verify.mutate(complete)}
          disabled={verify.isPending}
        />

        <Button
          label={t('auth.verify')}
          size="lg"
          fullWidth
          loading={verify.isPending}
          disabled={code.length < 6}
          onPress={() => verify.mutate(code)}
        />

        <View style={{ alignItems: 'center' }}>
          {cooldown > 0 ? (
            <Text variant="callout" color="textTertiary" tabular>
              {t('auth.resendIn', { seconds: cooldown })}
            </Text>
          ) : (
            <Pressable onPress={() => resend.mutate()} disabled={resend.isPending} hitSlop={8}>
              <Text variant="callout" color="primaryText">
                {t('auth.resendCode')}
              </Text>
            </Pressable>
          )}
        </View>

        {/* Default Supabase emails contain a confirmation LINK, not a code
            (template editing requires custom SMTP). Offer that path too. */}
        <View style={{ gap: spacing.xs, marginTop: spacing.md }}>
          <Text variant="footnote" color="textTertiary" align="center">
            {t('auth.linkFlowHint')}
          </Text>
          <Button
            label={t('auth.linkFlowCta')}
            variant="secondary"
            fullWidth
            onPress={() => router.replace('/login')}
          />
        </View>
      </View>
    </AuthScaffold>
  );
}
