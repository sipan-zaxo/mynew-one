import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Eye,
  Flag,
  Heart,
  MessageCircle,
  Trash2,
} from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
import { Alert, Dimensions, I18nManager, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useAuthStore } from '@/features/auth';
import { communityRepository } from '@/features/community';
import { AppError } from '@/lib/errors';
import { qk } from '@/lib/query/keys';
import { Avatar, Badge, Button, PressableScale, SkeletonRow, Text } from '@/shared/components/ui';
import { timeAgo } from '@/shared/lib/time';
import { toast } from '@/shared/store/ui.store';
import { minTouchTarget, useTheme } from '@/theme';

import { listingRepository } from '../api/listing.repository';
import { formatPrice } from '../types/marketplace.types';

const { width: SCREEN_WIDTH } = Dimensions.get('window');

export function ListingDetailScreen() {
  const { t } = useTranslation();
  const { colors, spacing, radius } = useTheme();
  const insets = useSafeAreaInsets();
  const queryClient = useQueryClient();
  const status = useAuthStore((s) => s.status);
  const myId = useAuthStore((s) => s.profile?.id);
  const { listingId } = useLocalSearchParams<{ listingId: string }>();
  const BackIcon = I18nManager.isRTL ? ArrowRight : ArrowLeft;

  const listing = useQuery({
    queryKey: qk.marketplace.detail(listingId ?? ''),
    queryFn: () => listingRepository.getById(listingId!),
    enabled: !!listingId,
  });

  const requireFullUser = (): boolean => {
    if (status === 'guest') {
      toast.info(t('auth.guestGateBody'));
      return false;
    }
    return true;
  };

  const favorite = useMutation({
    mutationFn: (next: boolean) => listingRepository.setFavorite(listingId!, next),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: qk.marketplace.detail(listingId ?? '') });
      queryClient.invalidateQueries({ queryKey: qk.marketplace.favorites });
    },
    onError: () => toast.error(t('errors.generic')),
  });

  const chat = useMutation({
    mutationFn: () => listingRepository.chatWithSeller(listingId!),
    onSuccess: (conversationId) => {
      queryClient.invalidateQueries({ queryKey: qk.chats.conversations });
      router.push({ pathname: '/dm/[conversationId]', params: { conversationId } });
    },
    onError: (error) =>
      toast.error(t(error instanceof AppError ? error.messageKey : 'errors.generic')),
  });

  const setStatus = useMutation({
    mutationFn: (next: 'active' | 'sold' | 'removed') => listingRepository.setStatus(listingId!, next),
    onSuccess: (_, next) => {
      queryClient.invalidateQueries({ queryKey: ['marketplace'] });
      if (next === 'removed') router.back();
    },
    onError: () => toast.error(t('errors.generic')),
  });

  const report = useMutation({
    mutationFn: (reason: 'scam' | 'inappropriate' | 'spam') =>
      communityRepository.report('listing', listingId!, reason),
    onSuccess: () => toast.success(t('community.reported')),
    onError: () => toast.error(t('errors.generic')),
  });

  const onReport = () => {
    if (!requireFullUser()) return;
    Alert.alert(t('marketplace.reportTitle'), undefined, [
      { text: t('marketplace.reasons.scam'), onPress: () => report.mutate('scam') },
      { text: t('community.reasons.inappropriate'), onPress: () => report.mutate('inappropriate') },
      { text: t('community.reasons.spam'), onPress: () => report.mutate('spam') },
      { text: t('common.cancel'), style: 'cancel' },
    ]);
  };

  if (listing.isPending) {
    return (
      <View
        style={{
          flex: 1,
          backgroundColor: colors.bgCanvas,
          padding: spacing.gutter,
          paddingTop: insets.top + spacing.md,
          gap: spacing.md,
        }}
      >
        <SkeletonRow />
        <SkeletonRow />
      </View>
    );
  }

  if (listing.isError || !listing.data) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.bgCanvas, alignItems: 'center', justifyContent: 'center' }}>
        <Text variant="callout" color="textTertiary">
          {t('errors.generic')}
        </Text>
      </View>
    );
  }

  const data = listing.data;
  const isMine = myId === data.sellerId;

  const onDelete = () => {
    Alert.alert(t('marketplace.deleteTitle'), t('marketplace.deleteBody'), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('community.delete'),
        style: 'destructive',
        onPress: () => setStatus.mutate('removed'),
      },
    ]);
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.bgCanvas }}>
      {/* Header */}
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: spacing.sm,
          paddingTop: insets.top + spacing.xs,
          paddingHorizontal: spacing.gutter,
          paddingBottom: spacing.xs,
        }}
      >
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
        <Text variant="title3" numberOfLines={1} style={{ flex: 1 }}>
          {t(`marketplace.categories.${data.category}`)}
        </Text>
        {!isMine ? (
          <PressableScale onPress={onReport} accessibilityLabel={t('marketplace.reportTitle')} hitSlop={8}>
            <Flag size={18} color={colors.textTertiary} />
          </PressableScale>
        ) : (
          <PressableScale onPress={onDelete} accessibilityLabel={t('community.delete')} hitSlop={8}>
            <Trash2 size={18} color={colors.textTertiary} />
          </PressableScale>
        )}
      </View>

      <ScrollView
        contentContainerStyle={{ paddingBottom: insets.bottom + 110 }}
        showsVerticalScrollIndicator={false}
      >
        {/* Images */}
        {data.imageUrls.length > 0 ? (
          <ScrollView horizontal pagingEnabled showsHorizontalScrollIndicator={false}>
            {data.imageUrls.map((url) => (
              <Image
                key={url}
                source={{ uri: url }}
                style={{ width: SCREEN_WIDTH, height: 280 }}
                contentFit="cover"
                transition={150}
                accessibilityIgnoresInvertColors
              />
            ))}
          </ScrollView>
        ) : null}

        <View style={{ padding: spacing.gutter, gap: spacing.sm }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs }}>
            <Text variant="title1" color="primaryText" tabular style={{ flex: 1 }}>
              {formatPrice(data.price, data.currency)}
            </Text>
            {data.status === 'sold' ? <Badge label={t('marketplace.sold')} tone="neutral" /> : null}
            {data.isNegotiable ? <Badge label={t('marketplace.negotiable')} /> : null}
          </View>

          <Text variant="title2">{data.title}</Text>

          <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: spacing.xs }}>
            {data.condition ? (
              <Badge label={t(`marketplace.conditions.${data.condition}`)} tone="neutral" />
            ) : null}
            <Text variant="caption" color="textTertiary">
              {data.city} · {timeAgo(data.createdAt)}
            </Text>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3 }}>
              <Eye size={13} color={colors.textTertiary} strokeWidth={2} />
              <Text variant="caption" color="textTertiary" tabular>
                {data.viewsCount}
              </Text>
            </View>
          </View>

          <View style={{ height: 1, backgroundColor: colors.borderSubtle }} />

          {/* Seller */}
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
            <Avatar uri={data.sellerAvatarUrl} name={data.sellerName} size={40} />
            <View style={{ flex: 1 }}>
              <Text variant="subhead">{data.sellerName}</Text>
              <Text variant="caption" color="textTertiary">
                {t('marketplace.seller')}
              </Text>
            </View>
          </View>

          <Text variant="body" color="textSecondary">
            {data.description}
          </Text>
        </View>
      </ScrollView>

      {/* Bottom actions */}
      <View
        style={{
          position: 'absolute',
          left: 0,
          right: 0,
          bottom: 0,
          flexDirection: 'row',
          gap: spacing.sm,
          padding: spacing.gutter,
          paddingBottom: insets.bottom + spacing.sm,
          backgroundColor: colors.bgCanvas,
          borderTopWidth: 1,
          borderTopColor: colors.borderSubtle,
        }}
      >
        {isMine ? (
          <View style={{ flex: 1 }}>
            <Button
              label={data.status === 'sold' ? t('marketplace.markActive') : t('marketplace.markSold')}
              variant={data.status === 'sold' ? 'secondary' : 'primary'}
              size="lg"
              fullWidth
              leftIcon={<CheckCircle2 size={18} color={data.status === 'sold' ? colors.primaryText : '#FFFFFF'} strokeWidth={2} />}
              loading={setStatus.isPending}
              onPress={() => setStatus.mutate(data.status === 'sold' ? 'active' : 'sold')}
            />
          </View>
        ) : (
          <>
            <PressableScale
              onPress={() => {
                if (requireFullUser()) favorite.mutate(!data.isFavorite);
              }}
              accessibilityLabel={t('marketplace.favorite')}
              style={{
                width: 56,
                height: 56,
                borderRadius: radius.md,
                backgroundColor: colors.bgSurface,
                borderWidth: 1,
                borderColor: data.isFavorite ? colors.danger : colors.borderSubtle,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Heart
                size={22}
                color={data.isFavorite ? colors.danger : colors.textSecondary}
                fill={data.isFavorite ? colors.danger : 'transparent'}
                strokeWidth={2}
              />
            </PressableScale>
            <View style={{ flex: 1 }}>
              <Button
                label={t('marketplace.chatWithSeller')}
                variant="gradient"
                size="lg"
                fullWidth
                leftIcon={<MessageCircle size={18} color="#FFFFFF" strokeWidth={2} />}
                loading={chat.isPending}
                disabled={data.status === 'sold'}
                onPress={() => {
                  if (requireFullUser()) chat.mutate();
                }}
              />
            </View>
          </>
        )}
      </View>
    </View>
  );
}
