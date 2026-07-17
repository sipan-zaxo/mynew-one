import { FlashList } from '@shopify/flash-list';
import { useInfiniteQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { ArrowLeft, ArrowRight, Briefcase, FileText, Plus, Search } from 'lucide-react-native';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, I18nManager, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useAuthStore } from '@/features/auth';
import { qk } from '@/lib/query/keys';
import { useDebouncedValue } from '@/shared/hooks/useDebouncedValue';
import { Badge, Card, Chip, EmptyState, Input, PressableScale, SkeletonRow, Text } from '@/shared/components/ui';
import { timeAgo } from '@/shared/lib/time';
import { toast } from '@/shared/store/ui.store';
import { minTouchTarget, moduleAccents, useTheme } from '@/theme';

import { jobsRepository, JOB_TYPES, type Job, type JobType } from '../api/jobs.repository';

export function salaryLabel(job: Job): string | null {
  if (job.salaryMin === null && job.salaryMax === null) return null;
  const fmt = (n: number) => n.toLocaleString('en-US');
  const cur = job.salaryCurrency === 'USD' ? '$' : 'IQD ';
  if (job.salaryMin !== null && job.salaryMax !== null)
    return `${cur}${fmt(job.salaryMin)}–${fmt(job.salaryMax)}`;
  return `${cur}${fmt(job.salaryMin ?? job.salaryMax ?? 0)}`;
}

export function JobsScreen() {
  const { t } = useTranslation();
  const { colors, spacing, radius } = useTheme();
  const insets = useSafeAreaInsets();
  const status = useAuthStore((s) => s.status);
  const BackIcon = I18nManager.isRTL ? ArrowRight : ArrowLeft;

  const [query, setQuery] = useState('');
  const [type, setType] = useState<JobType | undefined>(undefined);
  const debouncedQuery = useDebouncedValue(query, 350);
  const filters = useMemo(() => ({ query: debouncedQuery || undefined, type }), [debouncedQuery, type]);

  const list = useInfiniteQuery({
    queryKey: qk.jobs.list(filters),
    queryFn: ({ pageParam }) => jobsRepository.search(filters, pageParam ?? undefined),
    initialPageParam: null as string | null,
    getNextPageParam: (lastPage) => lastPage.nextCursor,
  });
  const items = useMemo(() => list.data?.pages.flatMap((p) => p.items) ?? [], [list.data]);

  const requireFullUser = (): boolean => {
    if (status === 'guest') {
      toast.info(t('auth.guestGateBody'));
      return false;
    }
    return true;
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.bgCanvas }}>
      <View style={{ paddingTop: insets.top + spacing.md, paddingHorizontal: spacing.gutter, gap: spacing.sm }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
          {router.canGoBack() ? (
            <PressableScale
              onPress={() => router.back()}
              accessibilityLabel="Back"
              style={{
                width: minTouchTarget,
                height: minTouchTarget,
                borderRadius: radius.sm,
                backgroundColor: colors.bgSurface,
                borderWidth: 1,
                borderColor: colors.borderSubtle,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <BackIcon size={20} color={colors.textPrimary} strokeWidth={2} />
            </PressableScale>
          ) : null}
          <Text variant="title1" style={{ flex: 1 }}>
            {t('jobs.title')}
          </Text>
          <PressableScale
            onPress={() => {
              if (requireFullUser()) router.push('/jobs/applications');
            }}
            accessibilityLabel={t('jobs.myApplications')}
            style={{
              width: 44,
              height: 44,
              borderRadius: radius.sm,
              backgroundColor: colors.bgSurface,
              borderWidth: 1,
              borderColor: colors.borderSubtle,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <FileText size={20} color={colors.textPrimary} strokeWidth={2} />
          </PressableScale>
          <PressableScale
            onPress={() => {
              if (requireFullUser()) router.push('/jobs/post');
            }}
            accessibilityLabel={t('jobs.postJob')}
            style={{
              width: 44,
              height: 44,
              borderRadius: radius.sm,
              backgroundColor: colors.primary,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Plus size={22} color={colors.textInverse} strokeWidth={2.25} />
          </PressableScale>
        </View>

        <Input
          placeholder={t('jobs.searchPlaceholder')}
          value={query}
          onChangeText={setQuery}
          leftIcon={<Search size={18} color={colors.textTertiary} />}
          autoCapitalize="none"
          returnKeyType="search"
        />

        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
          <View style={{ flexDirection: 'row', gap: spacing.xs }}>
            <Chip label={t('jobs.all')} selected={!type} onPress={() => setType(undefined)} />
            {JOB_TYPES.map((jt) => (
              <Chip
                key={jt}
                label={t(`jobs.types.${jt}`)}
                selected={type === jt}
                onPress={() => setType(type === jt ? undefined : jt)}
              />
            ))}
          </View>
        </ScrollView>
      </View>

      {list.isPending ? (
        <View style={{ padding: spacing.gutter, gap: spacing.md }}>
          <SkeletonRow />
          <SkeletonRow />
        </View>
      ) : items.length === 0 ? (
        <EmptyState
          art={<Briefcase size={40} color={moduleAccents.jobs} strokeWidth={1.5} />}
          title={t('jobs.emptyTitle')}
          body={t('jobs.emptyBody')}
        />
      ) : (
        <FlashList
          data={items}
          keyExtractor={(item) => item.id}
          renderItem={({ item }) => (
            <View style={{ paddingHorizontal: spacing.gutter, paddingBottom: spacing.sm }}>
              <Card
                onPress={() => router.push({ pathname: '/jobs/[jobId]', params: { jobId: item.id } })}
                style={{ gap: spacing.xxs }}
              >
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs }}>
                  <Text variant="subhead" style={{ flex: 1 }} numberOfLines={1}>
                    {item.title}
                  </Text>
                  <Badge label={t(`jobs.types.${item.type}`)} tone="neutral" />
                </View>
                <Text variant="footnote" color="textSecondary" numberOfLines={1}>
                  {item.companyName}
                  {item.city ? ` · ${item.city}` : ''}
                </Text>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
                  {salaryLabel(item) ? (
                    <Text variant="footnote" color="primaryText" tabular>
                      {salaryLabel(item)}
                    </Text>
                  ) : null}
                  <Text variant="caption" color="textTertiary">
                    {timeAgo(item.createdAt)} · {t('jobs.applicants', { count: item.applicationsCount })}
                  </Text>
                </View>
              </Card>
            </View>
          )}
          contentContainerStyle={{ paddingTop: spacing.sm, paddingBottom: insets.bottom + 40 }}
          onEndReached={() => {
            if (list.hasNextPage && !list.isFetchingNextPage) list.fetchNextPage();
          }}
          onEndReachedThreshold={0.4}
          onRefresh={() => list.refetch()}
          refreshing={list.isRefetching && !list.isFetchingNextPage}
          ListFooterComponent={
            list.isFetchingNextPage ? (
              <ActivityIndicator color={colors.primary} style={{ paddingVertical: spacing.md }} />
            ) : null
          }
        />
      )}
    </View>
  );
}
