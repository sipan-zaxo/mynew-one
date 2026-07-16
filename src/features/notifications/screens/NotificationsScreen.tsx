import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { Bell, CheckCheck, CheckCircle2, MessageCircle, Reply, UserPlus } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { AuthScaffold } from '@/features/auth/components/AuthScaffold';
import type { AppNotification } from '@/features/chats/types/chats.types';
import { qk } from '@/lib/query/keys';
import { Avatar, Card, EmptyState, PressableScale, SkeletonRow, Text } from '@/shared/components/ui';
import { timeAgo } from '@/shared/lib/time';
import { moduleAccents, useTheme } from '@/theme';

import { notificationsRepository } from '../api/notifications.repository';

function iconFor(type: string) {
  switch (type) {
    case 'reply':
      return Reply;
    case 'accepted':
      return CheckCircle2;
    case 'follow':
      return UserPlus;
    default:
      return MessageCircle;
  }
}

export function NotificationsScreen() {
  const { t } = useTranslation();
  const { colors, spacing, radius } = useTheme();
  const queryClient = useQueryClient();

  const notifications = useQuery({
    queryKey: qk.notifications.list,
    queryFn: notificationsRepository.list,
  });

  const markAll = useMutation({
    mutationFn: notificationsRepository.markAllRead,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: qk.notifications.list });
      queryClient.invalidateQueries({ queryKey: qk.notifications.unread });
    },
  });

  const open = (notification: AppNotification) => {
    const postId = notification.data?.postId;
    if (postId) {
      router.push({ pathname: '/community/post/[postId]', params: { postId } });
    }
  };

  const label = (notification: AppNotification): string => {
    const name =
      notification.actor?.fullName || notification.actor?.username || t('notifications.someone');
    switch (notification.type) {
      case 'comment':
        return t('notifications.comment', { name });
      case 'reply':
        return t('notifications.reply', { name });
      case 'accepted':
        return t('notifications.accepted', { name });
      case 'follow':
        return t('notifications.follow', { name });
      default:
        return notification.title;
    }
  };

  return (
    <AuthScaffold title={t('notifications.title')}>
      <View style={{ gap: spacing.md }}>
        {(notifications.data ?? []).some((n) => !n.readAt) ? (
          <PressableScale
            onPress={() => markAll.mutate()}
            accessibilityLabel={t('notifications.markAllRead')}
            style={{
              alignSelf: 'flex-end',
              flexDirection: 'row',
              alignItems: 'center',
              gap: 6,
              paddingHorizontal: spacing.sm,
              paddingVertical: 6,
              borderRadius: radius.full,
              backgroundColor: colors.bgSurface,
              borderWidth: 1,
              borderColor: colors.borderSubtle,
            }}
          >
            <CheckCheck size={14} color={colors.primaryText} strokeWidth={2} />
            <Text variant="caption" color="primaryText">
              {t('notifications.markAllRead')}
            </Text>
          </PressableScale>
        ) : null}

        {notifications.isPending ? (
          <View style={{ gap: spacing.sm }}>
            <SkeletonRow />
            <SkeletonRow />
            <SkeletonRow />
          </View>
        ) : (notifications.data ?? []).length === 0 ? (
          <View style={{ height: 300 }}>
            <EmptyState
              art={<Bell size={40} color={moduleAccents.community} strokeWidth={1.5} />}
              title={t('notifications.emptyTitle')}
              body={t('notifications.emptyBody')}
            />
          </View>
        ) : (
          <View style={{ gap: spacing.xs }}>
            {notifications.data!.map((notification) => {
              const Icon = iconFor(notification.type);
              return (
                <Card
                  key={notification.id}
                  onPress={() => open(notification)}
                  variant={notification.readAt ? 'outlined' : 'elevated'}
                  style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}
                >
                  {notification.actor ? (
                    <Avatar
                      uri={notification.actor.avatarUrl}
                      name={notification.actor.fullName || notification.actor.username}
                      size={40}
                    />
                  ) : (
                    <View
                      style={{
                        width: 40,
                        height: 40,
                        borderRadius: 20,
                        backgroundColor: colors.bgSunken,
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
                      <Icon size={18} color={colors.textSecondary} strokeWidth={2} />
                    </View>
                  )}
                  <View style={{ flex: 1 }}>
                    <Text variant="callout" numberOfLines={2}>
                      {label(notification)}
                    </Text>
                    <Text variant="caption" color="textTertiary">
                      {timeAgo(notification.createdAt)}
                    </Text>
                  </View>
                  {!notification.readAt ? (
                    <View
                      style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: colors.primary }}
                    />
                  ) : null}
                </Card>
              );
            })}
          </View>
        )}
      </View>
    </AuthScaffold>
  );
}
