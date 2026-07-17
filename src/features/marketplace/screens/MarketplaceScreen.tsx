import { FlashList } from '@shopify/flash-list';
import { useInfiniteQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { ArrowLeft, ArrowRight, Bookmark, Plus, Search, ShoppingBag, Tag } from 'lucide-react-native';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, I18nManager, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useAuthStore } from '@/features/auth';
import { qk } from '@/lib/query/keys';
import { useDebouncedValue } from '@/shared/hooks/useDebouncedValue';
import { Chip, EmptyState, Input, PressableScale, SkeletonRow, Text } from '@/shared/components/ui';
import { toast } from '@/shared/store/ui.store';
import { minTouchTarget, moduleAccents, useTheme } from '@/theme';

import { listingRepository } from '../api/listing.repository';
import { ListingCard } from '../components/ListingCard';
import { LISTING_CATEGORIES, type ListingCategory } from '../types/marketplace.types';

export function MarketplaceScreen() {
  const { t } = useTranslation();
  const { colors, spacing, radius } = useTheme();
  const insets = useSafeAreaInsets();
  const status = useAuthStore((s) => s.status);
  const BackIcon = I18nManager.isRTL ? ArrowRight : ArrowLeft;

  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<ListingCategory | undefined>(undefined);
  const debouncedQuery = useDebouncedValue(query, 350);

  const filters = useMemo(
    () => ({ query: debouncedQuery || undefined, category }),
    [debouncedQuery, category],
  );

  const list = useInfiniteQuery({
    queryKey: qk.marketplace.list(filters),
    queryFn: ({ pageParam }) => listingRepository.search(filters, pageParam ?? undefined),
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
      <View
        style={{
          paddingTop: insets.top + spacing.md,
          paddingHorizontal: spacing.gutter,
          gap: spacing.sm,
        }}
      >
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
            {t('marketplace.title')}
          </Text>
          <PressableScale
            onPress={() => {
              if (requireFullUser()) router.push('/marketplace/shelf');
            }}
            accessibilityLabel={t('marketplace.myItems')}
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
            <Bookmark size={20} color={colors.textPrimary} strokeWidth={2} />
          </PressableScale>
          <PressableScale
            onPress={() => {
              if (requireFullUser()) router.push('/marketplace/sell');
            }}
            accessibilityLabel={t('marketplace.sell')}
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
          placeholder={t('marketplace.searchPlaceholder')}
          value={query}
          onChangeText={setQuery}
          leftIcon={<Search size={18} color={colors.textTertiary} />}
          autoCapitalize="none"
          returnKeyType="search"
        />

        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
          <View style={{ flexDirection: 'row', gap: spacing.xs }}>
            <Chip label={t('marketplace.all')} selected={!category} onPress={() => setCategory(undefined)} />
            {LISTING_CATEGORIES.map((c) => (
              <Chip
                key={c}
                label={t(`marketplace.categories.${c}`)}
                selected={category === c}
                onPress={() => setCategory(category === c ? undefined : c)}
              />
            ))}
          </View>
        </ScrollView>
      </View>

      {list.isPending ? (
        <View style={{ padding: spacing.gutter, gap: spacing.md }}>
          <SkeletonRow />
          <SkeletonRow />
          <SkeletonRow />
        </View>
      ) : list.isError ? (
        <EmptyState
          art={<ShoppingBag size={40} color={moduleAccents.marketplace} strokeWidth={1.5} />}
          title={t('errors.generic')}
          actionLabel={t('common.retry')}
          onAction={() => list.refetch()}
        />
      ) : items.length === 0 ? (
        <EmptyState
          art={<Tag size={40} color={moduleAccents.marketplace} strokeWidth={1.5} />}
          title={t('marketplace.emptyTitle')}
          body={t('marketplace.emptyBody')}
          actionLabel={status === 'guest' ? undefined : t('marketplace.sell')}
          onAction={status === 'guest' ? undefined : () => router.push('/marketplace/sell')}
        />
      ) : (
        <FlashList
          data={items}
          numColumns={2}
          keyExtractor={(item) => item.id}
          renderItem={({ item, index }) => (
            <View
              style={{
                flex: 1,
                paddingBottom: spacing.sm,
                paddingStart: index % 2 === 0 ? spacing.gutter : spacing.xs / 2,
                paddingEnd: index % 2 === 1 ? spacing.gutter : spacing.xs / 2,
              }}
            >
              <ListingCard
                listing={item}
                onPress={() =>
                  router.push({
                    pathname: '/marketplace/[listingId]',
                    params: { listingId: item.id },
                  })
                }
              />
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
