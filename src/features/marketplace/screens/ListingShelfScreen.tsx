import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { Heart, Tag } from 'lucide-react-native';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { AuthScaffold } from '@/features/auth/components/AuthScaffold';
import { qk } from '@/lib/query/keys';
import { Chip, EmptyState, SkeletonRow } from '@/shared/components/ui';
import { moduleAccents, useTheme } from '@/theme';

import { listingRepository } from '../api/listing.repository';
import { ListingCard } from '../components/ListingCard';

type Shelf = 'mine' | 'favorites';

export function ListingShelfScreen() {
  const { t } = useTranslation();
  const { spacing } = useTheme();
  const [shelf, setShelf] = useState<Shelf>('favorites');

  const favorites = useQuery({
    queryKey: qk.marketplace.favorites,
    queryFn: listingRepository.myFavorites,
    enabled: shelf === 'favorites',
  });

  const mine = useQuery({
    queryKey: qk.marketplace.mine,
    queryFn: listingRepository.myListings,
    enabled: shelf === 'mine',
  });

  const active = shelf === 'favorites' ? favorites : mine;

  return (
    <AuthScaffold title={t('marketplace.myItems')}>
      <View style={{ gap: spacing.md }}>
        <View style={{ flexDirection: 'row', gap: spacing.xs }}>
          <Chip
            label={t('marketplace.favorites')}
            selected={shelf === 'favorites'}
            onPress={() => setShelf('favorites')}
          />
          <Chip
            label={t('marketplace.myListings')}
            selected={shelf === 'mine'}
            onPress={() => setShelf('mine')}
          />
        </View>

        {active.isPending ? (
          <View style={{ gap: spacing.sm }}>
            <SkeletonRow />
            <SkeletonRow />
          </View>
        ) : (active.data ?? []).length === 0 ? (
          <View style={{ height: 280 }}>
            <EmptyState
              art={
                shelf === 'favorites' ? (
                  <Heart size={40} color={moduleAccents.marketplace} strokeWidth={1.5} />
                ) : (
                  <Tag size={40} color={moduleAccents.marketplace} strokeWidth={1.5} />
                )
              }
              title={shelf === 'favorites' ? t('marketplace.noFavorites') : t('marketplace.noListings')}
              body={shelf === 'favorites' ? t('marketplace.noFavoritesBody') : t('marketplace.noListingsBody')}
              actionLabel={shelf === 'mine' ? t('marketplace.sell') : undefined}
              onAction={shelf === 'mine' ? () => router.push('/marketplace/sell') : undefined}
            />
          </View>
        ) : (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
            {active.data!.map((listing) => (
              <View key={listing.id} style={{ width: '47%' }}>
                <ListingCard
                  listing={listing}
                  onPress={() =>
                    router.push({
                      pathname: '/marketplace/[listingId]',
                      params: { listingId: listing.id },
                    })
                  }
                />
              </View>
            ))}
          </View>
        )}
      </View>
    </AuthScaffold>
  );
}
