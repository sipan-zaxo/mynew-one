import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Switch, TextInput, View } from 'react-native';

import { AuthScaffold } from '@/features/auth/components/AuthScaffold';
import { AppError } from '@/lib/errors';
import { qk } from '@/lib/query/keys';
import { Button, Card, Chip, Text } from '@/shared/components/ui';
import { toast } from '@/shared/store/ui.store';
import { useTheme } from '@/theme';

import { tutorsRepository, type TutorMode } from '../api/tutors.repository';

export function BecomeTutorScreen() {
  const { t } = useTranslation();
  const { colors, spacing, radius } = useTheme();
  const queryClient = useQueryClient();

  const existing = useQuery({ queryKey: qk.tutoring.me, queryFn: tutorsRepository.myTutorProfile });

  const [headline, setHeadline] = useState('');
  const [about, setAbout] = useState('');
  const [rate, setRate] = useState('');
  const [currency, setCurrency] = useState<'IQD' | 'USD'>('IQD');
  const [mode, setMode] = useState<TutorMode>('both');
  const [city, setCity] = useState('');
  const [isActive, setIsActive] = useState(true);
  const [loaded, setLoaded] = useState(false);

  // Prefill once when editing an existing profile.
  useEffect(() => {
    if (loaded || !existing.data) return;
    const profile = existing.data;
    setHeadline(profile.headline);
    setAbout(profile.about ?? '');
    setRate(String(profile.hourlyRate));
    setCurrency(profile.currency);
    setMode(profile.mode);
    setCity(profile.city ?? '');
    setIsActive(profile.isActive);
    setLoaded(true);
  }, [existing.data, loaded]);

  const save = useMutation({
    mutationFn: () =>
      tutorsRepository.upsertTutorProfile({
        headline,
        about: about || undefined,
        hourlyRate: Number(rate),
        currency,
        mode,
        city: city || undefined,
        isActive,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['tutoring'] });
      toast.success(t('tutoring.saved'));
      router.back();
    },
    onError: (error) =>
      toast.error(t(error instanceof AppError ? error.messageKey : 'errors.generic')),
  });

  const canSubmit =
    headline.trim().length >= 3 && rate.trim().length > 0 && Number(rate) >= 0 && !save.isPending;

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
    <AuthScaffold
      title={existing.data ? t('tutoring.editProfile') : t('tutoring.becomeTutor')}
      subtitle={t('tutoring.becomeSubtitle')}
    >
      <View style={{ gap: spacing.md }}>
        <TextInput
          value={headline}
          onChangeText={setHeadline}
          placeholder={t('tutoring.headlinePlaceholder')}
          placeholderTextColor={colors.textTertiary}
          maxLength={120}
          style={inputStyle}
          accessibilityLabel={t('tutoring.headlinePlaceholder')}
        />
        <TextInput
          value={about}
          onChangeText={setAbout}
          placeholder={t('tutoring.aboutPlaceholder')}
          placeholderTextColor={colors.textTertiary}
          multiline
          maxLength={2000}
          style={[inputStyle, { minHeight: 110, textAlignVertical: 'top' }]}
          accessibilityLabel={t('tutoring.aboutPlaceholder')}
        />

        <View style={{ flexDirection: 'row', gap: spacing.xs, alignItems: 'center' }}>
          <TextInput
            value={rate}
            onChangeText={(text) => setRate(text.replace(/[^0-9]/g, ''))}
            placeholder={t('tutoring.ratePlaceholder')}
            placeholderTextColor={colors.textTertiary}
            keyboardType="number-pad"
            maxLength={9}
            style={[inputStyle, { flex: 1 }]}
            accessibilityLabel={t('tutoring.ratePlaceholder')}
          />
          <Chip label="IQD" selected={currency === 'IQD'} onPress={() => setCurrency('IQD')} />
          <Chip label="USD" selected={currency === 'USD'} onPress={() => setCurrency('USD')} />
        </View>

        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs }}>
          {(['online', 'in_person', 'both'] as TutorMode[]).map((m) => (
            <Chip key={m} label={t(`tutoring.modes.${m}`)} selected={mode === m} onPress={() => setMode(m)} />
          ))}
        </View>

        <TextInput
          value={city}
          onChangeText={setCity}
          placeholder={t('marketplace.cityPlaceholder')}
          placeholderTextColor={colors.textTertiary}
          maxLength={80}
          style={inputStyle}
          accessibilityLabel={t('marketplace.cityPlaceholder')}
        />

        <Card style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
          <View style={{ flex: 1 }}>
            <Text variant="subhead">{t('tutoring.activeLabel')}</Text>
            <Text variant="caption" color="textTertiary">
              {t('tutoring.activeHint')}
            </Text>
          </View>
          <Switch
            value={isActive}
            onValueChange={setIsActive}
            trackColor={{ true: colors.primary, false: colors.borderSubtle }}
            accessibilityLabel={t('tutoring.activeLabel')}
          />
        </Card>

        <Button
          label={t('common.save')}
          variant="gradient"
          size="lg"
          fullWidth
          disabled={!canSubmit}
          loading={save.isPending}
          onPress={() => save.mutate()}
        />
      </View>
    </AuthScaffold>
  );
}
