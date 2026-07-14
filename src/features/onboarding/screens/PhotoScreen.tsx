import { useMutation } from '@tanstack/react-query';
import * as ImagePicker from 'expo-image-picker';
import { Image } from 'expo-image';
import { Camera, ImagePlus } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { profileRepository, useAuthStore } from '@/features/auth';
import { AppError } from '@/lib/errors';
import { Button, PressableScale, Text } from '@/shared/components/ui';
import { toast } from '@/shared/store/ui.store';
import { useTheme } from '@/theme';

import { WizardScaffold } from '../components/WizardScaffold';
import { useOnboardingStore } from '../store/onboarding.store';

export function PhotoScreen() {
  const { t } = useTranslation();
  const { colors, spacing } = useTheme();
  const store = useOnboardingStore();
  const setProfile = useAuthStore((s) => s.setProfile);

  const pick = async (useCamera: boolean) => {
    const options: ImagePicker.ImagePickerOptions = {
      mediaTypes: ['images'],
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.8,
    };
    const result = useCamera
      ? await (async () => {
          const perm = await ImagePicker.requestCameraPermissionsAsync();
          if (!perm.granted) return null;
          return ImagePicker.launchCameraAsync(options);
        })()
      : await ImagePicker.launchImageLibraryAsync(options);

    if (result && !result.canceled && result.assets[0]) {
      store.setAvatarUri(result.assets[0].uri);
    }
  };

  const finish = useMutation({
    mutationFn: async (withPhoto: boolean) => {
      let avatarUrl: string | undefined;
      if (withPhoto && store.avatarUri) {
        avatarUrl = await profileRepository.uploadAvatar(store.avatarUri);
      }
      return profileRepository.completeOnboarding({
        universityId: store.universityId!,
        departmentId: store.departmentId!,
        stage: store.stage!,
        interestIds: store.interestIds,
        avatarUrl,
      });
    },
    onSuccess: (profile) => {
      store.reset();
      // Status flips to 'signedIn' → root gate routes into tabs.
      setProfile(profile);
    },
    onError: (error) => {
      toast.error(t(error instanceof AppError ? error.messageKey : 'errors.generic'));
    },
  });

  return (
    <WizardScaffold
      step={4}
      title={t('onboarding.addPhoto')}
      ctaLabel={t('common.done')}
      ctaLoading={finish.isPending}
      onNext={() => finish.mutate(true)}
      onSkip={finish.isPending ? undefined : () => finish.mutate(false)}
      skipLabel={t('common.skip')}
    >
      <View style={{ alignItems: 'center', gap: spacing.lg, paddingTop: spacing.xl }}>
        <PressableScale onPress={() => pick(false)} accessibilityLabel={t('onboarding.addPhoto')}>
          <View
            style={{
              width: 160,
              height: 160,
              borderRadius: 80,
              backgroundColor: colors.primaryTint,
              borderWidth: 2,
              borderColor: colors.primaryTintBorder,
              alignItems: 'center',
              justifyContent: 'center',
              overflow: 'hidden',
            }}
          >
            {store.avatarUri ? (
              <Image
                source={{ uri: store.avatarUri }}
                style={{ width: '100%', height: '100%' }}
                contentFit="cover"
              />
            ) : (
              <ImagePlus size={48} color={colors.primaryText} strokeWidth={1.5} />
            )}
          </View>
        </PressableScale>

        <View style={{ flexDirection: 'row', gap: spacing.sm }}>
          <Button
            label={t('onboarding.gallery')}
            variant="secondary"
            leftIcon={<ImagePlus size={18} color={colors.primaryText} />}
            onPress={() => pick(false)}
          />
          <Button
            label={t('onboarding.camera')}
            variant="secondary"
            leftIcon={<Camera size={18} color={colors.primaryText} />}
            onPress={() => pick(true)}
          />
        </View>

        {store.avatarUri ? (
          <Text variant="footnote" color="textTertiary">
            {t('onboarding.photoHint')}
          </Text>
        ) : null}
      </View>
    </WizardScaffold>
  );
}
