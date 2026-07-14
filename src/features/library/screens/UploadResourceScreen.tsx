import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import * as DocumentPicker from 'expo-document-picker';
import { router } from 'expo-router';
import { FileUp, X } from 'lucide-react-native';
import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { ScrollView, View } from 'react-native';
import { z } from 'zod';

import { useAuthStore } from '@/features/auth';
import { AuthScaffold } from '@/features/auth/components/AuthScaffold';
import { AppError } from '@/lib/errors';
import { LANGUAGE_META, SUPPORTED_LANGUAGES } from '@/lib/i18n';
import { qk } from '@/lib/query/keys';
import { Button, Chip, Input, PressableScale, Text } from '@/shared/components/ui';
import { toast } from '@/shared/store/ui.store';
import { useTheme } from '@/theme';

import { resourceRepository } from '../api/resource.repository';
import { RESOURCE_TYPES, type ResourceType } from '../types/library.types';

const MAX_FILE_BYTES = 50 * 1024 * 1024;
const ACCEPTED_TYPES = [
  'application/pdf',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'image/jpeg',
  'image/png',
  'image/webp',
];

const uploadSchema = z.object({
  title: z.string().trim().min(3, 'validation.titleMin').max(200, 'validation.titleMax'),
  description: z.string().trim().max(2000, 'validation.descriptionMax').optional(),
  year: z
    .string()
    .regex(/^$|^(19|20)\d{2}$/, 'validation.year')
    .optional(),
});
type UploadForm = z.infer<typeof uploadSchema>;

interface PickedFile {
  uri: string;
  name: string;
  size: number;
  mimeType: string;
}

export function UploadResourceScreen() {
  const { t, i18n } = useTranslation();
  const { colors, spacing, radius } = useTheme();
  const queryClient = useQueryClient();
  const profile = useAuthStore((s) => s.profile);

  const [file, setFile] = useState<PickedFile | null>(null);
  const [type, setType] = useState<ResourceType>('note');
  const [language, setLanguage] = useState(i18n.language);
  const [stage, setStage] = useState<number | undefined>(profile?.stage ?? undefined);

  const { control, handleSubmit } = useForm<UploadForm>({
    resolver: zodResolver(uploadSchema),
    defaultValues: { title: '', description: '', year: '' },
  });

  const pickFile = async () => {
    const result = await DocumentPicker.getDocumentAsync({
      type: ACCEPTED_TYPES,
      copyToCacheDirectory: true,
    });
    if (result.canceled || !result.assets[0]) return;
    const asset = result.assets[0];
    if ((asset.size ?? 0) > MAX_FILE_BYTES) {
      toast.error(t('library.fileTooLarge'));
      return;
    }
    setFile({
      uri: asset.uri,
      name: asset.name,
      size: asset.size ?? 0,
      mimeType: asset.mimeType ?? 'application/pdf',
    });
  };

  const upload = useMutation({
    mutationFn: (values: UploadForm) =>
      resourceRepository.create({
        type,
        title: values.title,
        description: values.description || undefined,
        stage,
        language,
        year: values.year ? Number(values.year) : undefined,
        file: file!,
      }),
    onSuccess: (resource) => {
      queryClient.invalidateQueries({ queryKey: qk.library.all });
      toast.success(t('library.uploaded'));
      router.replace({ pathname: '/library/[resourceId]', params: { resourceId: resource.id } });
    },
    onError: (error) =>
      toast.error(t(error instanceof AppError ? error.messageKey : 'errors.generic')),
  });

  return (
    <AuthScaffold title={t('library.upload')} subtitle={t('library.uploadHint')}>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ gap: spacing.lg }}>
        {/* File picker */}
        {file ? (
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: spacing.sm,
              padding: spacing.md,
              borderRadius: radius.md,
              backgroundColor: colors.primaryTint,
              borderWidth: 1,
              borderColor: colors.primaryTintBorder,
            }}
          >
            <FileUp size={22} color={colors.primaryText} strokeWidth={1.75} />
            <View style={{ flex: 1 }}>
              <Text variant="subhead" numberOfLines={1}>
                {file.name}
              </Text>
              <Text variant="footnote" color="textTertiary">
                {(file.size / 1048576).toFixed(1)} MB
              </Text>
            </View>
            <PressableScale onPress={() => setFile(null)} accessibilityLabel={t('common.cancel')}>
              <X size={20} color={colors.textSecondary} />
            </PressableScale>
          </View>
        ) : (
          <PressableScale
            onPress={pickFile}
            accessibilityLabel={t('library.pickFile')}
            style={{
              alignItems: 'center',
              gap: spacing.xs,
              padding: spacing.xl,
              borderRadius: radius.md,
              borderWidth: 2,
              borderStyle: 'dashed',
              borderColor: colors.borderStrong,
              backgroundColor: colors.bgSurface,
            }}
          >
            <FileUp size={32} color={colors.primary} strokeWidth={1.5} />
            <Text variant="headline">{t('library.pickFile')}</Text>
            <Text variant="footnote" color="textTertiary">
              PDF · PPTX · DOCX · JPG/PNG — {t('library.maxSize')}
            </Text>
          </PressableScale>
        )}

        {/* Type */}
        <View style={{ gap: spacing.xs }}>
          <Text variant="subhead" color="textSecondary">
            {t('library.type')}
          </Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs }}>
            {RESOURCE_TYPES.map((rt) => (
              <Chip
                key={rt}
                label={t(`library.types.${rt}`)}
                selected={type === rt}
                onPress={() => setType(rt)}
              />
            ))}
          </View>
        </View>

        <Controller
          control={control}
          name="title"
          render={({ field, fieldState }) => (
            <Input
              label={t('library.titleLabel')}
              value={field.value}
              onChangeText={field.onChange}
              onBlur={field.onBlur}
              error={fieldState.error ? t(fieldState.error.message!) : undefined}
            />
          )}
        />
        <Controller
          control={control}
          name="description"
          render={({ field, fieldState }) => (
            <Input
              label={t('library.descriptionLabel')}
              value={field.value ?? ''}
              onChangeText={field.onChange}
              onBlur={field.onBlur}
              error={fieldState.error ? t(fieldState.error.message!) : undefined}
              multiline
              numberOfLines={3}
              style={{ minHeight: 72, textAlignVertical: 'top' }}
            />
          )}
        />

        {type === 'past_exam' ? (
          <Controller
            control={control}
            name="year"
            render={({ field, fieldState }) => (
              <Input
                label={t('library.yearLabel')}
                value={field.value ?? ''}
                onChangeText={field.onChange}
                onBlur={field.onBlur}
                error={fieldState.error ? t(fieldState.error.message!) : undefined}
                keyboardType="number-pad"
                maxLength={4}
              />
            )}
          />
        ) : null}

        {/* Language + stage */}
        <View style={{ gap: spacing.xs }}>
          <Text variant="subhead" color="textSecondary">
            {t('settings.language')}
          </Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs }}>
            {SUPPORTED_LANGUAGES.map((lang) => (
              <Chip
                key={lang}
                label={LANGUAGE_META[lang].native}
                selected={language === lang}
                onPress={() => setLanguage(lang)}
              />
            ))}
          </View>
        </View>

        <View style={{ gap: spacing.xs }}>
          <Text variant="subhead" color="textSecondary">
            {t('onboarding.stage')}
          </Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs }}>
            {[1, 2, 3, 4, 5, 6].map((s) => (
              <Chip
                key={s}
                label={t('onboarding.stageN', { n: s })}
                selected={stage === s}
                onPress={() => setStage(stage === s ? undefined : s)}
              />
            ))}
          </View>
        </View>

        <Button
          label={t('library.publish')}
          variant="gradient"
          size="lg"
          fullWidth
          disabled={!file}
          loading={upload.isPending}
          onPress={handleSubmit((values) => upload.mutate(values))}
        />
      </ScrollView>
    </AuthScaffold>
  );
}
