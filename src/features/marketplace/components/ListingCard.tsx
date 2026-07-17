import { Image } from 'expo-image';
import { ImageOff } from 'lucide-react-native';
import { memo } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { Badge, Card, Text } from '@/shared/components/ui';
import { timeAgo } from '@/shared/lib/time';
import { useTheme } from '@/theme';

import { formatPrice, type Listing } from '../types/marketplace.types';

export const ListingCard = memo(function ListingCard({
  listing,
  onPress,
}: {
  listing: Listing;
  onPress: () => void;
}) {
  const { t } = useTranslation();
  const { colors, spacing } = useTheme();

  return (
    <Card onPress={onPress} style={{ padding: 0, overflow: 'hidden' }}>
      {listing.imageUrls.length > 0 ? (
        <Image
          source={{ uri: listing.imageUrls[0] }}
          style={{ width: '100%', height: 130 }}
          contentFit="cover"
          transition={150}
          accessibilityIgnoresInvertColors
        />
      ) : (
        <View
          style={{
            width: '100%',
            height: 130,
            backgroundColor: colors.bgSunken,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <ImageOff size={24} color={colors.textTertiary} strokeWidth={1.5} />
        </View>
      )}
      <View style={{ padding: spacing.sm, gap: 2 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xxs }}>
          <Text variant="subhead" color="primaryText" style={{ flex: 1 }} numberOfLines={1} tabular>
            {formatPrice(listing.price, listing.currency)}
          </Text>
          {listing.status === 'sold' ? <Badge label={t('marketplace.sold')} tone="neutral" /> : null}
        </View>
        <Text variant="footnote" numberOfLines={2} style={{ minHeight: 34 }}>
          {listing.title}
        </Text>
        <Text variant="caption" color="textTertiary" numberOfLines={1}>
          {listing.city} · {timeAgo(listing.createdAt)}
        </Text>
      </View>
    </Card>
  );
});
