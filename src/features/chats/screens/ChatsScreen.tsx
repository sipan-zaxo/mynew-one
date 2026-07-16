import { useQuery } from '@tanstack/react-query';
import { router, useFocusEffect } from 'expo-router';
import { Compass, MessagesSquare, Plus, UserPlus, Users } from 'lucide-react-native';
import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useAuthStore } from '@/features/auth';
import { qk } from '@/lib/query/keys';
import { Avatar, Card, Chip, EmptyState, PressableScale, SkeletonRow, Text } from '@/shared/components/ui';
import { timeAgo } from '@/shared/lib/time';
import { moduleAccents, useTheme } from '@/theme';

import { dmRepository } from '../api/dm.repository';
import { groupsRepository } from '../api/groups.repository';

type Section = 'dms' | 'groups';

export function ChatsScreen() {
  const { t } = useTranslation();
  const { colors, spacing, radius } = useTheme();
  const insets = useSafeAreaInsets();
  const status = useAuthStore((s) => s.status);
  const [section, setSection] = useState<Section>('dms');

  const conversations = useQuery({
    queryKey: qk.chats.conversations,
    queryFn: dmRepository.conversations,
    enabled: status === 'signedIn',
  });

  const groups = useQuery({
    queryKey: qk.chats.myGroups,
    queryFn: groupsRepository.myGroups,
    enabled: status === 'signedIn',
  });

  // Chats go stale fast — refresh whenever the tab regains focus.
  useFocusEffect(
    useCallback(() => {
      if (status !== 'signedIn') return;
      conversations.refetch();
      groups.refetch();
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [status]),
  );

  if (status === 'guest') {
    return (
      <View style={{ flex: 1, backgroundColor: colors.bgCanvas, paddingTop: insets.top }}>
        <EmptyState
          art={<MessagesSquare size={40} color={moduleAccents.groups} strokeWidth={1.5} />}
          title={t('auth.guestGateTitle')}
          body={t('auth.guestGateBody')}
        />
      </View>
    );
  }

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
            {t('tabs.chats')}
          </Text>
          {section === 'dms' ? (
            <PressableScale
              onPress={() => router.push('/dm/new')}
              accessibilityLabel={t('chats.newDm')}
              style={{
                width: 44,
                height: 44,
                borderRadius: radius.sm,
                backgroundColor: colors.primary,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <UserPlus size={20} color={colors.textInverse} strokeWidth={2} />
            </PressableScale>
          ) : (
            <>
              <PressableScale
                onPress={() => router.push('/groups/browse')}
                accessibilityLabel={t('chats.browseGroups')}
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
                onPress={() => router.push('/groups/create')}
                accessibilityLabel={t('chats.createGroup')}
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
            </>
          )}
        </View>

        <View style={{ flexDirection: 'row', gap: spacing.xs }}>
          <Chip label={t('chats.dms')} selected={section === 'dms'} onPress={() => setSection('dms')} />
          <Chip
            label={t('chats.groups')}
            selected={section === 'groups'}
            onPress={() => setSection('groups')}
          />
        </View>
      </View>

      <ScrollView
        contentContainerStyle={{
          padding: spacing.gutter,
          paddingBottom: insets.bottom + 100,
          gap: spacing.xs,
        }}
        showsVerticalScrollIndicator={false}
      >
        {section === 'dms' ? (
          conversations.isPending ? (
            <View style={{ gap: spacing.sm }}>
              <SkeletonRow />
              <SkeletonRow />
            </View>
          ) : (conversations.data ?? []).length === 0 ? (
            <View style={{ height: 300 }}>
              <EmptyState
                art={<MessagesSquare size={40} color={moduleAccents.groups} strokeWidth={1.5} />}
                title={t('chats.noDmsTitle')}
                body={t('chats.noDmsBody')}
                actionLabel={t('chats.newDm')}
                onAction={() => router.push('/dm/new')}
              />
            </View>
          ) : (
            conversations.data!.map((conversation) => (
              <Card
                key={conversation.id}
                onPress={() =>
                  router.push({
                    pathname: '/dm/[conversationId]',
                    params: { conversationId: conversation.id },
                  })
                }
                style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}
              >
                <Avatar
                  uri={conversation.otherUser.avatarUrl}
                  name={conversation.otherUser.fullName || conversation.otherUser.username}
                  size={48}
                />
                <View style={{ flex: 1 }}>
                  <Text variant="subhead" numberOfLines={1}>
                    {conversation.otherUser.fullName || conversation.otherUser.username}
                  </Text>
                  <Text
                    variant="footnote"
                    color={conversation.unread ? 'textPrimary' : 'textTertiary'}
                    numberOfLines={1}
                  >
                    {conversation.lastMessage?.body ?? t('chats.noMessagesYet')}
                  </Text>
                </View>
                <View style={{ alignItems: 'flex-end', gap: 4 }}>
                  <Text variant="caption" color="textTertiary">
                    {timeAgo(conversation.lastMessageAt)}
                  </Text>
                  {conversation.unread ? (
                    <View
                      style={{
                        width: 10,
                        height: 10,
                        borderRadius: 5,
                        backgroundColor: colors.primary,
                      }}
                    />
                  ) : null}
                </View>
              </Card>
            ))
          )
        ) : groups.isPending ? (
          <View style={{ gap: spacing.sm }}>
            <SkeletonRow />
            <SkeletonRow />
          </View>
        ) : (groups.data ?? []).length === 0 ? (
          <View style={{ height: 300 }}>
            <EmptyState
              art={<Users size={40} color={moduleAccents.groups} strokeWidth={1.5} />}
              title={t('chats.noGroupsTitle')}
              body={t('chats.noGroupsBody')}
              actionLabel={t('chats.browseGroups')}
              onAction={() => router.push('/groups/browse')}
            />
          </View>
        ) : (
          groups.data!.map((group) => (
            <Card
              key={group.id}
              onPress={() =>
                router.push({ pathname: '/groups/[groupId]', params: { groupId: group.id } })
              }
              style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}
            >
              <View
                style={{
                  width: 48,
                  height: 48,
                  borderRadius: radius.sm,
                  backgroundColor: `${moduleAccents.groups}1F`,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Users size={22} color={moduleAccents.groups} strokeWidth={1.75} />
              </View>
              <View style={{ flex: 1 }}>
                <Text variant="subhead" numberOfLines={1}>
                  {group.name}
                </Text>
                <Text variant="caption" color="textTertiary">
                  {t('chats.memberCount', { count: group.membersCount })}
                  {group.isPrivate ? ` · ${t('chats.private')}` : ''}
                </Text>
              </View>
            </Card>
          ))
        )}
      </ScrollView>
    </View>
  );
}
