import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, View } from 'react-native';

import { qk } from '@/lib/query/keys';
import { Chip, EmptyState, SkeletonRow, Text } from '@/shared/components/ui';
import { useTheme } from '@/theme';

import { academicRepository } from '../api/academic.repository';
import { WizardScaffold } from '../components/WizardScaffold';
import { useOnboardingStore } from '../store/onboarding.store';

export function DepartmentScreen() {
  const { t } = useTranslation();
  const { spacing } = useTheme();
  const universityId = useOnboardingStore((s) => s.universityId);
  const setDepartment = useOnboardingStore((s) => s.setDepartment);

  const [collegeId, setCollegeId] = useState<string | null>(null);
  const [departmentId, setDepartmentId] = useState<string | null>(null);
  const [stage, setStage] = useState<number | null>(null);

  const colleges = useQuery({
    queryKey: qk.academic.colleges(universityId ?? ''),
    queryFn: () => academicRepository.getColleges(universityId!),
    enabled: !!universityId,
  });

  const departments = useQuery({
    queryKey: qk.academic.departments(collegeId ?? ''),
    queryFn: () => academicRepository.getDepartments(collegeId!),
    enabled: !!collegeId,
  });

  const selectedDepartment = departments.data?.find((d) => d.id === departmentId);
  const stageCount = selectedDepartment?.stages ?? 0;

  const ready = !!collegeId && !!departmentId && !!stage;

  return (
    <WizardScaffold
      step={2}
      title={t('onboarding.chooseDepartment')}
      ctaLabel={t('common.continue')}
      ctaDisabled={!ready}
      onNext={() => {
        setDepartment(collegeId!, departmentId!, stage!);
        router.push('/interests');
      }}
    >
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ gap: spacing.lg }}>
        <View style={{ gap: spacing.sm }}>
          <Text variant="title3">{t('onboarding.college')}</Text>
          {colleges.isPending ? (
            <SkeletonRow />
          ) : colleges.isError ? (
            <EmptyState
              title={t('errors.generic')}
              actionLabel={t('common.retry')}
              onAction={() => colleges.refetch()}
            />
          ) : colleges.data.length === 0 ? (
            <Text variant="callout" color="textTertiary">
              {t('onboarding.noCollegesYet')}
            </Text>
          ) : (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs }}>
              {colleges.data.map((c) => (
                <Chip
                  key={c.id}
                  label={c.name}
                  selected={collegeId === c.id}
                  onPress={() => {
                    setCollegeId(c.id);
                    setDepartmentId(null);
                    setStage(null);
                  }}
                />
              ))}
            </View>
          )}
        </View>

        {collegeId ? (
          <View style={{ gap: spacing.sm }}>
            <Text variant="title3">{t('onboarding.department')}</Text>
            {departments.isPending ? (
              <SkeletonRow />
            ) : departments.isError ? (
              <EmptyState
                title={t('errors.generic')}
                actionLabel={t('common.retry')}
                onAction={() => departments.refetch()}
              />
            ) : (
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs }}>
                {departments.data.map((d) => (
                  <Chip
                    key={d.id}
                    label={d.name}
                    selected={departmentId === d.id}
                    onPress={() => {
                      setDepartmentId(d.id);
                      setStage(null);
                    }}
                  />
                ))}
              </View>
            )}
          </View>
        ) : null}

        {departmentId && stageCount > 0 ? (
          <View style={{ gap: spacing.sm }}>
            <Text variant="title3">{t('onboarding.stage')}</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs }}>
              {Array.from({ length: stageCount }, (_, i) => i + 1).map((s) => (
                <Chip
                  key={s}
                  label={t('onboarding.stageN', { n: s })}
                  selected={stage === s}
                  onPress={() => setStage(s)}
                />
              ))}
            </View>
          </View>
        ) : null}
      </ScrollView>
    </WizardScaffold>
  );
}
