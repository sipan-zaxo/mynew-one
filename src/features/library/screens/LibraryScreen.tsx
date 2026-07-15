import { FlashList } from '@shopify/flash-list';
import { useInfiniteQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { Library, Plus, Search } from 'lucide-react-native';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useAuthStore } from '@/features/auth';
import { qk } from '@/lib/query/keys';
import { useDebouncedValue } from '@/shared/hooks/useDebouncedValue';
import {
  Button,
  Chip,
  EmptyState,
  Input,
  PressableScale,
  SkeletonRow,
  Text,
} from '@/shared/components/ui';
import { toast } from '@/shared/store/ui.store';
import { useTheme } from '@/theme';

import { resourceRepository } from '../api/resource.repository';
import { ContributorsRail } from '../components/ContributorsRail';
import { ResourceCard } from '../components/ResourceCard';
import {
  RESOURCE_TYPES,
  type Resource,
  type ResourceSort,
  type ResourceType,
} from '../types/library.types';

const SORTS: ResourceSort[] = ['newest', 'top_rated', 'most_downloaded'];

export function LibraryScreen() {
  const { t } = useTranslation();
  const { colors, spacing, radius } = useTheme();
  const insets = useSafeAreaInsets();
  const status = useAuthStore((s) => s.status);

  const [query, setQuery] = useState('');
  const [type, setType] = useState<ResourceType | undefined>(undefined);
  const [sort, setSort] = useState<ResourceSort>('newest');
  const debouncedQuery = useDebouncedValue(query, 350);

  const filters = useMemo(
    () => ({ query: debouncedQuery || undefined, type, sort }),
    [debouncedQuery, type, sort],
  );

  const list = useInfiniteQuery({
    queryKey: qk.library.list(filters),
    queryFn: ({ pageParam }) => resourceRepository.search(filters, pageParam ?? undefined),
    initialPageParam: null as string | null,
    getNextPageParam: (lastPage) => lastPage.nextCursor,
  });

  const items = useMemo(() => list.data?.pages.flatMap((p) => p.items) ?? [], [list.data]);

  const onUpload = () => {
    if (status === 'guest') {
      toast.info(t('auth.guestGateBody'));
      return;
    }
    router.push('/library/upload');
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.bgCanvas }}>
      <View
        style={{
          paddingTop: insets.top + spacing.md,
          paddingHorizontal: spacing.gutter,
          gap: spacing.sm,
        }}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
          <Text variant="title1" style={{ flex: 1 }}>
            {t('tabs.library')}
          </Text>
          <PressableScale
            onPress={onUpload}
            accessibilityLabel={t('library.upload')}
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
          placeholder={t('library.searchPlaceholder')}
          value={query}
          onChangeText={setQuery}
          leftIcon={<Search size={18} color={colors.textTertiary} />}
          autoCapitalize="none"
          returnKeyType="search"
        />

        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
          <View style={{ flexDirection: 'row', gap: spacing.xs }}>
            <Chip
              label={t('library.all')}
              selected={!type}
              onPress={() => setType(undefined)}
            />
            {RESOURCE_TYPES.map((rt) => (
              <Chip
                key={rt}
                label={t(`library.types.${rt}`)}
                selected={type === rt}
                onPress={() => setType(type === rt ? undefined : rt)}
              />
            ))}
          </View>
        </ScrollView>

        <View style={{ flexDirection: 'row', gap: spacing.xs }}>
          {SORTS.map((s) => (
            <Chip
              key={s}
              label={t(`library.sort.${s}`)}
              selected={sort === s}
              onPress={() => setSort(s)}
            />
          ))}
        </View>
      </View>

      {list.isPending ? (
        <View style={{ padding: spacing.gutter, gap: spacing.md }}>
          <SkeletonRow />
          <SkeletonRow />
          <SkeletonRow />
          <SkeletonRow />
        </View>
      ) : list.isError ? (
        <EmptyState
          title={t('errors.generic')}
          body={t('errors.network')}
          actionLabel={t('common.retry')}
          onAction={() => list.refetch()}
        />
      ) : items.length === 0 ? (
        <EmptyState
          art={<Library size={40} color={colors.primary} strokeWidth={1.5} />}
          title={t('library.emptyTitle')}
          body={t('library.emptyBody')}
          actionLabel={t('library.upload')}
          onAction={onUpload}
        />
      ) : (
        <FlashList<Resource>
          data={items}
          renderItem={({ item }) => (
            <View style={{ paddingHorizontal: spacing.gutter, paddingBottom: spacing.sm }}>
              <ResourceCard resource={item} />
            </View>
          )}
          keyExtractor={(item) => item.id}
          ListHeaderComponent={
            !debouncedQuery && !type ? (
              <View style={{ paddingHorizontal: spacing.gutter, paddingBottom: spacing.sm }}>
                <ContributorsRail />
              </View>
            ) : null
          }
          contentContainerStyle={{ paddingTop: spacing.sm, paddingBottom: insets.bottom + 90 }}
          onEndReached={() => {
            if (list.hasNextPage && !list.isFetchingNextPage) list.fetchNextPage();
          }}
          onEndReachedThreshold={0.4}
          refreshing={list.isRefetching && !list.isFetchingNextPage}
          onRefresh={() => list.refetch()}
          ListFooterComponent={
            list.isFetchingNextPage ? (
              <ActivityIndicator color={colors.primary} style={{ paddingVertical: spacing.md }} />
            ) : null
          }
          showsVerticalScrollIndicator={false}
        />
      )}

      {status === 'guest' && items.length > 0 ? (
        <View style={{ position: 'absolute', bottom: insets.bottom + 8, left: spacing.gutter, right: spacing.gutter }}>
          <Button label={t('auth.guestGateTitle')} variant="gradient" onPress={() => {}} />
        </View>
      ) : null}
    </View>
  );
}
