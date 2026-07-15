import { FlashList } from '@shopify/flash-list';
import { useQuery } from '@tanstack/react-query';
import { Bookmark, FileUp } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { AuthScaffold } from '@/features/auth/components/AuthScaffold';
import { qk } from '@/lib/query/keys';
import { EmptyState, SkeletonRow } from '@/shared/components/ui';
import { useTheme } from '@/theme';

import { resourceRepository } from '../api/resource.repository';
import { ResourceCard } from '../components/ResourceCard';
import type { Resource } from '../types/library.types';

/** Shared list screen for the profile shelves: saved resources & my uploads. */
function ResourceShelf({
  titleKey,
  emptyTitleKey,
  emptyBodyKey,
  icon: Icon,
  queryKey,
  queryFn,
}: {
  titleKey: string;
  emptyTitleKey: string;
  emptyBodyKey: string;
  icon: typeof Bookmark;
  queryKey: readonly unknown[];
  queryFn: () => Promise<Resource[]>;
}) {
  const { t } = useTranslation();
  const { colors, spacing } = useTheme();

  const list = useQuery({ queryKey, queryFn });

  return (
    <AuthScaffold title={t(titleKey)}>
      {list.isPending ? (
        <View style={{ gap: spacing.md }}>
          <SkeletonRow />
          <SkeletonRow />
          <SkeletonRow />
        </View>
      ) : list.isError ? (
        <EmptyState
          title={t('errors.generic')}
          actionLabel={t('common.retry')}
          onAction={() => list.refetch()}
        />
      ) : list.data.length === 0 ? (
        <View style={{ height: 320 }}>
          <EmptyState
            art={<Icon size={40} color={colors.primary} strokeWidth={1.5} />}
            title={t(emptyTitleKey)}
            body={t(emptyBodyKey)}
          />
        </View>
      ) : (
        <FlashList<Resource>
          data={list.data}
          renderItem={({ item }) => (
            <View style={{ paddingBottom: spacing.sm }}>
              <ResourceCard resource={item} />
            </View>
          )}
          keyExtractor={(item) => item.id}
          refreshing={list.isRefetching}
          onRefresh={() => list.refetch()}
          showsVerticalScrollIndicator={false}
        />
      )}
    </AuthScaffold>
  );
}

export function SavedResourcesScreen() {
  return (
    <ResourceShelf
      titleKey="profile.savedItems"
      emptyTitleKey="profile.savedEmptyTitle"
      emptyBodyKey="profile.savedEmptyBody"
      icon={Bookmark}
      queryKey={qk.library.bookmarked}
      queryFn={() => resourceRepository.bookmarked()}
    />
  );
}

export function MyUploadsScreen() {
  return (
    <ResourceShelf
      titleKey="profile.myUploads"
      emptyTitleKey="profile.uploadsEmptyTitle"
      emptyBodyKey="profile.uploadsEmptyBody"
      icon={FileUp}
      queryKey={qk.library.myUploads}
      queryFn={() => resourceRepository.myUploads()}
    />
  );
}
