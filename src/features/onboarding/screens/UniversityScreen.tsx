import { FlashList } from '@shopify/flash-list';
import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { Check, School, Search } from 'lucide-react-native';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { qk } from '@/lib/query/keys';
import { Card, EmptyState, Input, SkeletonRow, Text } from '@/shared/components/ui';
import { useTheme } from '@/theme';

import { academicRepository } from '../api/academic.repository';
import { WizardScaffold } from '../components/WizardScaffold';
import { useOnboardingStore } from '../store/onboarding.store';
import type { University } from '../types/onboarding.types';

export function UniversityScreen() {
  const { t } = useTranslation();
  const { colors, spacing, radius } = useTheme();
  const [query, setQuery] = useState('');
  const universityId = useOnboardingStore((s) => s.universityId);
  const setUniversity = useOnboardingStore((s) => s.setUniversity);

  const universities = useQuery({
    queryKey: qk.academic.universities,
    queryFn: academicRepository.getUniversities,
    staleTime: 24 * 60 * 60 * 1000,
  });

  const filtered = useMemo(() => {
    if (!universities.data) return [];
    const q = query.trim().toLowerCase();
    if (!q) return universities.data;
    return universities.data.filter(
      (u) => u.name.toLowerCase().includes(q) || u.city.toLowerCase().includes(q),
    );
  }, [universities.data, query]);

  const renderItem = ({ item }: { item: University }) => {
    const selected = item.id === universityId;
    return (
      <View style={{ paddingBottom: spacing.xs }}>
        <Card
          variant={selected ? 'outlined' : 'flat'}
          onPress={() => setUniversity(item.id)}
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: spacing.sm,
            borderWidth: 1.5,
            borderColor: selected ? colors.primary : colors.borderSubtle,
          }}
        >
          <View
            style={{
              width: 44,
              height: 44,
              borderRadius: radius.sm,
              backgroundColor: colors.primaryTint,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <School size={22} color={colors.primaryText} strokeWidth={1.75} />
          </View>
          <View style={{ flex: 1 }}>
            <Text variant="headline" numberOfLines={1}>
              {item.name}
            </Text>
            <Text variant="footnote" color="textTertiary">
              {item.city}
            </Text>
          </View>
          {selected ? <Check size={22} color={colors.primary} strokeWidth={2.5} /> : null}
        </Card>
      </View>
    );
  };

  return (
    <WizardScaffold
      step={1}
      title={t('onboarding.chooseUniversity')}
      ctaLabel={t('common.continue')}
      ctaDisabled={!universityId}
      onNext={() => router.push('/department')}
    >
      <View style={{ flex: 1, gap: spacing.sm }}>
        <Input
          placeholder={t('common.search')}
          value={query}
          onChangeText={setQuery}
          leftIcon={<Search size={18} color={colors.textTertiary} />}
          autoCapitalize="none"
        />
        {universities.isPending ? (
          <View style={{ gap: spacing.md, paddingTop: spacing.sm }}>
            <SkeletonRow />
            <SkeletonRow />
            <SkeletonRow />
            <SkeletonRow />
          </View>
        ) : universities.isError ? (
          <EmptyState
            title={t('errors.generic')}
            body={t('errors.network')}
            actionLabel={t('common.retry')}
            onAction={() => universities.refetch()}
          />
        ) : (
          <FlashList
            data={filtered}
            renderItem={renderItem}
            keyExtractor={(item) => item.id}
            showsVerticalScrollIndicator={false}
          />
        )}
      </View>
    </WizardScaffold>
  );
}
