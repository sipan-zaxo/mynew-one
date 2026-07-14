import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation } from '@tanstack/react-query';
import { Link } from 'expo-router';
import { Eye, EyeOff, Lock, Mail } from 'lucide-react-native';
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
import { loginSchema, type LoginInput } from '../validation';

export function LoginScreen() {
  const { t } = useTranslation();
  const { colors, spacing } = useTheme();
  const [showPassword, setShowPassword] = useState(false);

  const { control, handleSubmit } = useForm<LoginInput>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: '', password: '' },
  });

  const signIn = useMutation({
    mutationFn: (input: LoginInput) => authRepository.signIn(input.email, input.password),
    // Success needs no handler — the session listener flips auth status and the root gate redirects.
    onError: (error) => {
      toast.error(t(error instanceof AppError ? error.messageKey : 'errors.generic'));
    },
  });

  return (
    <AuthScaffold title={t('auth.login')} subtitle={t('auth.welcomeTitle')}>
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
              secureTextEntry={!showPassword}
              autoComplete="current-password"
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

        <Link href="/forgot-password" asChild>
          <Pressable hitSlop={8} style={{ alignSelf: 'flex-end' }}>
            <Text variant="subhead" color="primaryText">
              {t('auth.forgotPassword')}
            </Text>
          </Pressable>
        </Link>

        <Button
          label={t('auth.login')}
          size="lg"
          fullWidth
          loading={signIn.isPending}
          onPress={handleSubmit((values) => signIn.mutate(values))}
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
            {t('auth.noAccount')}
          </Text>
          <Link href="/register" replace asChild>
            <Pressable hitSlop={8}>
              <Text variant="callout" color="primaryText">
                {t('auth.register')}
              </Text>
            </Pressable>
          </Link>
        </View>
      </View>
    </AuthScaffold>
  );
}
