import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation } from '@tanstack/react-query';
import { MailCheck, Mail } from 'lucide-react-native';
import { Controller, useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { AppError } from '@/lib/errors';
import { Button, Input, Text } from '@/shared/components/ui';
import { toast } from '@/shared/store/ui.store';
import { useTheme } from '@/theme';

import { authRepository } from '../api/auth.repository';
import { AuthScaffold } from '../components/AuthScaffold';
import { forgotPasswordSchema, type ForgotPasswordInput } from '../validation';

export function ForgotPasswordScreen() {
  const { t } = useTranslation();
  const { colors, spacing } = useTheme();

  const { control, handleSubmit, getValues } = useForm<ForgotPasswordInput>({
    resolver: zodResolver(forgotPasswordSchema),
    defaultValues: { email: '' },
  });

  const request = useMutation({
    mutationFn: (input: ForgotPasswordInput) => authRepository.requestPasswordReset(input.email),
    onError: (error) => {
      toast.error(t(error instanceof AppError ? error.messageKey : 'errors.generic'));
    },
  });

  if (request.isSuccess) {
    return (
      <AuthScaffold title={t('auth.resetSentTitle')}>
        <View style={{ alignItems: 'center', gap: spacing.md, paddingTop: spacing.xl }}>
          <MailCheck size={48} color={colors.success} strokeWidth={1.5} />
          <Text variant="body" color="textSecondary" align="center">
            {t('auth.resetSentBody', { email: getValues('email') })}
          </Text>
        </View>
      </AuthScaffold>
    );
  }

  return (
    <AuthScaffold title={t('auth.forgotPassword')} subtitle={t('auth.forgotHint')}>
      <View style={{ gap: spacing.md }}>
        <Controller
          control={control}
          name="email"
          render={({ field, fieldState }) => (
            <Input
              label={t('auth.email')}
              value={field.value}
              onChangeText={field.onChange}
              onBlur={field.onBlur}
              error={fieldState.error ? t(fieldState.error.message!) : undefined}
              keyboardType="email-address"
              autoCapitalize="none"
              autoComplete="email"
              leftIcon={<Mail size={18} color={colors.textTertiary} />}
            />
          )}
        />
        <Button
          label={t('auth.sendResetLink')}
          size="lg"
          fullWidth
          loading={request.isPending}
          onPress={handleSubmit((values) => request.mutate(values))}
        />
      </View>
    </AuthScaffold>
  );
}
