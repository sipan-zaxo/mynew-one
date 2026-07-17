import { useMutation, useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, TextInput, View } from 'react-native';

import { AuthScaffold } from '@/features/auth/components/AuthScaffold';
import { AppError } from '@/lib/errors';
import { Button, Chip, Text } from '@/shared/components/ui';
import { toast } from '@/shared/store/ui.store';
import { useTheme } from '@/theme';

import { jobsRepository, JOB_TYPES, type JobType } from '../api/jobs.repository';

export function PostJobScreen() {
  const { t } = useTranslation();
  const { colors, spacing, radius } = useTheme();
  const queryClient = useQueryClient();

  const [companyName, setCompanyName] = useState('');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [type, setType] = useState<JobType>('part_time');
  const [city, setCity] = useState('');
  const [salaryMin, setSalaryMin] = useState('');
  const [salaryMax, setSalaryMax] = useState('');
  const [currency, setCurrency] = useState<'IQD' | 'USD'>('IQD');
  const [applyUrl, setApplyUrl] = useState('');

  const post = useMutation({
    mutationFn: () =>
      jobsRepository.postJob({
        companyName,
        title,
        description,
        type,
        city: city || undefined,
        salaryMin: salaryMin ? Number(salaryMin) : undefined,
        salaryMax: salaryMax ? Number(salaryMax) : undefined,
        salaryCurrency: currency,
        applyUrl: applyUrl || undefined,
      }),
    onSuccess: (jobId) => {
      queryClient.invalidateQueries({ queryKey: ['jobs'] });
      router.replace({ pathname: '/jobs/[jobId]', params: { jobId } });
    },
    onError: (error) =>
      toast.error(t(error instanceof AppError ? error.messageKey : 'errors.generic')),
  });

  const canSubmit =
    companyName.trim().length >= 2 &&
    title.trim().length >= 3 &&
    description.trim().length >= 10 &&
    !post.isPending;

  const inputStyle = {
    backgroundColor: colors.bgSunken,
    borderRadius: radius.sm,
    borderWidth: 1.5,
    borderColor: colors.borderSubtle,
    paddingHorizontal: spacing.md,
    paddingVertical: 12,
    color: colors.textPrimary,
    fontSize: 15,
    fontFamily: 'Inter_400Regular',
  } as const;

  return (
    <AuthScaffold title={t('jobs.postJob')} subtitle={t('jobs.postJobSubtitle')}>
      <View style={{ gap: spacing.md }}>
        <TextInput
          value={companyName}
          onChangeText={setCompanyName}
          placeholder={t('jobs.companyPlaceholder')}
          placeholderTextColor={colors.textTertiary}
          maxLength={120}
          style={inputStyle}
          accessibilityLabel={t('jobs.companyPlaceholder')}
        />
        <TextInput
          value={title}
          onChangeText={setTitle}
          placeholder={t('jobs.titlePlaceholder')}
          placeholderTextColor={colors.textTertiary}
          maxLength={150}
          style={inputStyle}
          accessibilityLabel={t('jobs.titlePlaceholder')}
        />
        <TextInput
          value={description}
          onChangeText={setDescription}
          placeholder={t('jobs.descriptionPlaceholder')}
          placeholderTextColor={colors.textTertiary}
          multiline
          maxLength={10000}
          style={[inputStyle, { minHeight: 130, textAlignVertical: 'top' }]}
          accessibilityLabel={t('jobs.descriptionPlaceholder')}
        />

        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
          <View style={{ flexDirection: 'row', gap: spacing.xs }}>
            {JOB_TYPES.map((jt) => (
              <Chip key={jt} label={t(`jobs.types.${jt}`)} selected={type === jt} onPress={() => setType(jt)} />
            ))}
          </View>
        </ScrollView>

        <TextInput
          value={city}
          onChangeText={setCity}
          placeholder={t('marketplace.cityPlaceholder')}
          placeholderTextColor={colors.textTertiary}
          maxLength={80}
          style={inputStyle}
          accessibilityLabel={t('marketplace.cityPlaceholder')}
        />

        <View style={{ gap: spacing.xs }}>
          <Text variant="subhead">{t('jobs.salaryLabel')}</Text>
          <View style={{ flexDirection: 'row', gap: spacing.xs, alignItems: 'center' }}>
            <TextInput
              value={salaryMin}
              onChangeText={(text) => setSalaryMin(text.replace(/[^0-9]/g, ''))}
              placeholder={t('jobs.salaryMin')}
              placeholderTextColor={colors.textTertiary}
              keyboardType="number-pad"
              style={[inputStyle, { flex: 1 }]}
              accessibilityLabel={t('jobs.salaryMin')}
            />
            <TextInput
              value={salaryMax}
              onChangeText={(text) => setSalaryMax(text.replace(/[^0-9]/g, ''))}
              placeholder={t('jobs.salaryMax')}
              placeholderTextColor={colors.textTertiary}
              keyboardType="number-pad"
              style={[inputStyle, { flex: 1 }]}
              accessibilityLabel={t('jobs.salaryMax')}
            />
            <Chip label="IQD" selected={currency === 'IQD'} onPress={() => setCurrency('IQD')} />
            <Chip label="USD" selected={currency === 'USD'} onPress={() => setCurrency('USD')} />
          </View>
        </View>

        <TextInput
          value={applyUrl}
          onChangeText={setApplyUrl}
          placeholder={t('jobs.applyUrlPlaceholder')}
          placeholderTextColor={colors.textTertiary}
          autoCapitalize="none"
          keyboardType="url"
          style={inputStyle}
          accessibilityLabel={t('jobs.applyUrlPlaceholder')}
        />

        <Button
          label={t('jobs.publish')}
          variant="gradient"
          size="lg"
          fullWidth
          disabled={!canSubmit}
          loading={post.isPending}
          onPress={() => post.mutate()}
        />
      </View>
    </AuthScaffold>
  );
}
