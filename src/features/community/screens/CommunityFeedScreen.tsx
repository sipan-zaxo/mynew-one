import { FlashList } from '@shopify/flash-list';
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { Compass, Plus, Users } from 'lucide-react-native';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useAuthStore } from '@/features/auth';
import { pickLocalized } from '@/lib/i18n';
import { qk } from '@/lib/query/keys';
import { Chip, EmptyState, PressableScale, SkeletonRow, Text } from '@/shared/components/ui';
import { toast } from '@/shared/store/ui.store';
import { moduleAccents, useTheme } from '@/theme';

import { communityRepository } from '../api/community.repository';
import { PostCard } from '../components/PostCard';
import type { FeedSort, Post } from '../types/community.types';

export function CommunityFeedScreen() {
  const { t } = useTranslation();
  const { colors, spacing, radius } = useTheme();
  const insets = useSafeAreaInsets();
  const status = useAuthStore((s) => s.status);
  const queryClient = useQueryClient();

  const [communityId, setCommunityId] = useState<string | undefined>(undefined);
  const [sort, setSort] = useState<FeedSort>('hot');
  const filters = useMemo(() => ({ communityId, sort }), [communityId, sort]);

  const communities = useQuery({
    queryKey: qk.community.communities,
    queryFn: communityRepository.listCommunities,
  });

  const feed = useInfiniteQuery({
    queryKey: qk.community.feed(filters),
    queryFn: ({ pageParam }) => communityRepository.feed(filters, pageParam ?? undefined),
    initialPageParam: null as string | null,
    getNextPageParam: (lastPage) => lastPage.nextCursor,
  });

  const posts = useMemo(() => feed.data?.pages.flatMap((p) => p.posts) ?? [], [feed.data]);

  /** Optimistically patch a post across every cached feed page. */
  const patchPost = (postId: string, patch: (post: Post) => Post) => {
    queryClient.setQueriesData(
      { queryKey: ['community', 'feed'] },
      (data: typeof feed.data | undefined) =>
        data
          ? {
              ...data,
              pages: data.pages.map((page) => ({
                ...page,
                posts: page.posts.map((p) => (p.id === postId ? patch(p) : p)),
              })),
            }
          : data,
    );
  };

  const vote = useMutation({
    mutationFn: ({ postId, value }: { postId: string; value: -1 | 0 | 1 }) =>
      communityRepository.vote(postId, value),
    onMutate: async ({ postId, value }) => {
      patchPost(postId, (post) => {
        const upvotes = post.upvotes - (post.myVote === 1 ? 1 : 0) + (value === 1 ? 1 : 0);
        const downvotes = post.downvotes - (post.myVote === -1 ? 1 : 0) + (value === -1 ? 1 : 0);
        return { ...post, myVote: value, upvotes, downvotes };
      });
    },
    onError: () => {
      toast.error(t('errors.generic'));
      queryClient.invalidateQueries({ queryKey: ['community', 'feed'] });
    },
  });

  const onVote = (post: Post, value: -1 | 0 | 1) => {
    if (status === 'guest') {
      toast.info(t('auth.guestGateBody'));
      return;
    }
    vote.mutate({ postId: post.id, value });
  };

  const onCompose = () => {
    if (status === 'guest') {
      toast.info(t('auth.guestGateBody'));
      return;
    }
    router.push('/community/compose');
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
            {t('tabs.community')}
          </Text>
          <PressableScale
            onPress={() => router.push('/community/browse')}
            accessibilityLabel={t('community.browseTitle')}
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
            <Compass size={20} color={colors.textPrimary} strokeWidth={2} />
          </PressableScale>
          <PressableScale
            onPress={onCompose}
            accessibilityLabel={t('community.newPost')}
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

        {/* Communities rail */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
          <View style={{ flexDirection: 'row', gap: spacing.xs }}>
            <Chip
              label={t('community.all')}
              selected={!communityId}
              onPress={() => setCommunityId(undefined)}
            />
            {communities.data?.map((community) => (
              <Chip
                key={community.id}
                label={`${community.icon ?? ''} ${pickLocalized(community.name)}`.trim()}
                selected={communityId === community.id}
                onPress={() =>
                  setCommunityId(communityId === community.id ? undefined : community.id)
                }
              />
            ))}
          </View>
        </ScrollView>

        {/* Sort */}
        <View style={{ flexDirection: 'row', gap: spacing.xs }}>
          <Chip label={t('community.hot')} selected={sort === 'hot'} onPress={() => setSort('hot')} />
          <Chip label={t('community.new')} selected={sort === 'new'} onPress={() => setSort('new')} />
        </View>
      </View>

      {feed.isPending ? (
        <View style={{ padding: spacing.gutter, gap: spacing.md }}>
          <SkeletonRow />
          <SkeletonRow />
          <SkeletonRow />
        </View>
      ) : feed.isError ? (
        <EmptyState
          art={<Users size={40} color={moduleAccents.community} strokeWidth={1.5} />}
          title={t('errors.generic')}
          actionLabel={t('common.retry')}
          onAction={() => feed.refetch()}
        />
      ) : posts.length === 0 ? (
        <EmptyState
          art={<Users size={40} color={moduleAccents.community} strokeWidth={1.5} />}
          title={t('community.emptyTitle')}
          body={t('community.emptyBody')}
          actionLabel={status === 'guest' ? undefined : t('community.newPost')}
          onAction={status === 'guest' ? undefined : onCompose}
        />
      ) : (
        <FlashList
          data={posts}
          keyExtractor={(item) => item.id}
          renderItem={({ item }) => (
            <View style={{ paddingHorizontal: spacing.gutter, paddingBottom: spacing.sm }}>
              <PostCard
                post={item}
                onPress={() =>
                  router.push({ pathname: '/community/post/[postId]', params: { postId: item.id } })
                }
                onVote={(value) => onVote(item, value)}
              />
            </View>
          )}
          contentContainerStyle={{ paddingTop: spacing.sm, paddingBottom: insets.bottom + 90 }}
          onEndReached={() => {
            if (feed.hasNextPage && !feed.isFetchingNextPage) feed.fetchNextPage();
          }}
          onEndReachedThreshold={0.4}
          onRefresh={() => feed.refetch()}
          refreshing={feed.isRefetching && !feed.isFetchingNextPage}
          ListFooterComponent={
            feed.isFetchingNextPage ? (
              <ActivityIndicator color={colors.primary} style={{ paddingVertical: spacing.md }} />
            ) : null
          }
        />
      )}
    </View>
  );
}
