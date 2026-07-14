import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation } from '@tanstack/react-query';
import * as ImagePicker from 'expo-image-picker';
import { router } from 'expo-router';
import { Camera } from 'lucide-react-native';
import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { z } from 'zod';

import { profileRepository, useAuthStore } from '@/features/auth';
import { AppError } from '@/lib/errors';
import { AuthScaffold } from '@/features/auth/components/AuthScaffold';
import { Avatar, Button, Input, PressableScale } from '@/shared/components/ui';
import { toast } from '@/shared/store/ui.store';
import { useTheme } from '@/theme';

const editSchema = z.object({
  fullName: z.string().trim().min(2, 'validation.nameMin').max(60, 'validation.nameMax'),
  bio: z.string().trim().max(300, 'validation.bioMax'),
});
type EditInput = z.infer<typeof editSchema>;

export function EditProfileScreen() {
  const { t } = useTranslation();
  const { colors, spacing } = useTheme();
  const profile = useAuthStore((s) => s.profile);
  const setProfile = useAuthStore((s) => s.setProfile);
  const [newAvatarUri, setNewAvatarUri] = useState<string | null>(null);

  const { control, handleSubmit } = useForm<EditInput>({
    resolver: zodResolver(editSchema),
    defaultValues: { fullName: profile?.fullName ?? '', bio: profile?.bio ?? '' },
  });

  const pickAvatar = async () => {
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.8,
    });
    if (!result.canceled && result.assets[0]) setNewAvatarUri(result.assets[0].uri);
  };

  const save = useMutation({
    mutationFn: async (input: EditInput) => {
      const avatarUrl = newAvatarUri
        ? await profileRepository.uploadAvatar(newAvatarUri)
        : undefined;
      return profileRepository.update({
        fullName: input.fullName,
        bio: input.bio || null,
        ...(avatarUrl ? { avatarUrl } : null),
      });
    },
    onSuccess: (updated) => {
      setProfile(updated);
      toast.success(t('profile.saved'));
      router.back();
    },
    onError: (error) => {
      toast.error(t(error instanceof AppError ? error.messageKey : 'errors.generic'));
    },
  });

  if (!profile) return null;

  return (
    <AuthScaffold title={t('profile.edit')}>
      <View style={{ gap: spacing.lg }}>
        <View style={{ alignItems: 'center' }}>
          <PressableScale onPress={pickAvatar} accessibilityLabel={t('onboarding.addPhoto')}>
            <View>
              <Avatar
                uri={newAvatarUri ?? profile.avatarUrl}
                name={profile.fullName}
                size={96}
              />
              <View
                style={{
                  position: 'absolute',
                  bottom: 0,
                  right: 0,
                  width: 32,
                  height: 32,
                  borderRadius: 16,
                  backgroundColor: colors.primary,
                  alignItems: 'center',
                  justifyContent: 'center',
                  borderWidth: 2,
                  borderColor: colors.bgCanvas,
                }}
              >
                <Camera size={16} color={colors.textInverse} strokeWidth={2} />
              </View>
            </View>
          </PressableScale>
        </View>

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
            />
          )}
        />
        <Controller
          control={control}
          name="bio"
          render={({ field, fieldState }) => (
            <Input
              label={t('profile.bio')}
              value={field.value}
              onChangeText={field.onChange}
              onBlur={field.onBlur}
              error={fieldState.error ? t(fieldState.error.message!) : undefined}
              multiline
              numberOfLines={3}
              style={{ minHeight: 72, textAlignVertical: 'top' }}
            />
          )}
        />

        <Button
          label={t('common.save')}
          size="lg"
          fullWidth
          loading={save.isPending}
          onPress={handleSubmit((values) => save.mutate(values))}
        />
      </View>
    </AuthScaffold>
  );
}
