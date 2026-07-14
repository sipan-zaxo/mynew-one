import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { ScrollView, View } from 'react-native';

import { qk } from '@/lib/query/keys';
import { Chip, EmptyState, SkeletonRow, Text } from '@/shared/components/ui';
import { useTheme } from '@/theme';

import { academicRepository } from '../api/academic.repository';
import { WizardScaffold } from '../components/WizardScaffold';
import { useOnboardingStore } from '../store/onboarding.store';

const MIN_INTERESTS = 3;

export function InterestsScreen() {
  const { t } = useTranslation();
  const { spacing } = useTheme();
  const interestIds = useOnboardingStore((s) => s.interestIds);
  const toggleInterest = useOnboardingStore((s) => s.toggleInterest);

  const interests = useQuery({
    queryKey: qk.academic.interests,
    queryFn: academicRepository.getInterests,
    staleTime: 24 * 60 * 60 * 1000,
  });

  return (
    <WizardScaffold
      step={3}
      title={t('onboarding.chooseInterests')}
      hint={t('onboarding.interestsHint')}
      ctaLabel={
        interestIds.length >= MIN_INTERESTS
          ? t('common.continue')
          : t('onboarding.pickMore', { count: MIN_INTERESTS - interestIds.length })
      }
      ctaDisabled={interestIds.length < MIN_INTERESTS}
      onNext={() => router.push('/photo')}
    >
      {interests.isPending ? (
        <View style={{ gap: spacing.md }}>
          <SkeletonRow />
          <SkeletonRow />
        </View>
      ) : interests.isError ? (
        <EmptyState
          title={t('errors.generic')}
          actionLabel={t('common.retry')}
          onAction={() => interests.refetch()}
        />
      ) : (
        <ScrollView showsVerticalScrollIndicator={false}>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs }}>
            {interests.data.map((interest) => (
              <Chip
                key={interest.id}
                label={interest.name}
                selected={interestIds.includes(interest.id)}
                onPress={() => toggleInterest(interest.id)}
              />
            ))}
          </View>
          <View style={{ paddingTop: spacing.md }}>
            <Text variant="footnote" color="textTertiary">
              {t('onboarding.selectedCount', { count: interestIds.length })}
            </Text>
          </View>
        </ScrollView>
      )}
    </WizardScaffold>
  );
}
