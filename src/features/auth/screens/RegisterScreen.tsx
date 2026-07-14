import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation } from '@tanstack/react-query';
import { Link, router } from 'expo-router';
import { Eye, EyeOff, Lock, Mail, User } from 'lucide-react-native';
import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';

import { AppError } from '@/lib/errors';
import { Button, Input, Text } from '@/shared/components/ui';
import { toast } from '@/shared/store/ui.store';
import { useTheme } from '@/theme';

import { authRepository } from '../api/auth.repository';
import { AuthScaffold } from '../components/AuthScaffold';
import { registerSchema, type RegisterInput } from '../validation';

export function RegisterScreen() {
  const { t } = useTranslation();
  const { colors, spacing } = useTheme();
  const [showPassword, setShowPassword] = useState(false);

  const { control, handleSubmit } = useForm<RegisterInput>({
    resolver: zodResolver(registerSchema),
    defaultValues: { fullName: '', email: '', password: '' },
  });

  const signUp = useMutation({
    mutationFn: (input: RegisterInput) => authRepository.signUp(input),
    onSuccess: (_, input) => {
      router.push({ pathname: '/verify-email', params: { email: input.email } });
    },
    onError: (error) => {
      toast.error(t(error instanceof AppError ? error.messageKey : 'errors.generic'));
    },
  });

  return (
    <AuthScaffold title={t('auth.register')} subtitle={t('common.tagline')}>
      <View style={{ gap: spacing.md }}>
        <Controller
          control={control}
          name="fullName"
          render={({ field, fieldState }) => (
            <Input
              label={t('auth.fullName')}
              value={field.value}
              onChangeText={field.onChange}
              onBlur={field.onBlur}
              error={fieldState.error ? t(fieldState.error.message!) : undefined}
              autoComplete="name"
              leftIcon={<User size={18} color={colors.textTertiary} />}
            />
          )}
        />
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
        <Controller
          control={control}
          name="password"
          render={({ field, fieldState }) => (
            <Input
              label={t('auth.password')}
              value={field.value}
              onChangeText={field.onChange}
              onBlur={field.onBlur}
              error={fieldState.error ? t(fieldState.error.message!) : undefined}
              hint={t('validation.passwordMin')}
              secureTextEntry={!showPassword}
              autoComplete="new-password"
              leftIcon={<Lock size={18} color={colors.textTertiary} />}
              rightIcon={
                <Pressable
                  onPress={() => setShowPassword((v) => !v)}
                  accessibilityLabel={showPassword ? 'Hide password' : 'Show password'}
                  hitSlop={8}
                >
                  {showPassword ? (
                    <EyeOff size={18} color={colors.textTertiary} />
                  ) : (
                    <Eye size={18} color={colors.textTertiary} />
                  )}
                </Pressable>
              }
            />
          )}
        />

        <Button
          label={t('auth.register')}
          variant="gradient"
          size="lg"
          fullWidth
          loading={signUp.isPending}
          onPress={handleSubmit((values) => signUp.mutate(values))}
        />

        <View
          style={{
            flexDirection: 'row',
            justifyContent: 'center',
            gap: spacing.xxs,
            marginTop: spacing.xs,
          }}
        >
          <Text variant="callout" color="textSecondary">
            {t('auth.haveAccount')}
          </Text>
          <Link href="/login" replace asChild>
            <Pressable hitSlop={8}>
              <Text variant="callout" color="primaryText">
                {t('auth.login')}
              </Text>
            </Pressable>
          </Link>
        </View>
      </View>
    </AuthScaffold>
  );
}
