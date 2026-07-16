import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { ArrowLeft, ArrowRight, Info, Megaphone, Send } from 'lucide-react-native';
import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  I18nManager,
  KeyboardAvoidingView,
  Platform,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useAuthStore } from '@/features/auth';
import { AppError } from '@/lib/errors';
import { qk } from '@/lib/query/keys';
import { Avatar, PressableScale, SkeletonRow, Text } from '@/shared/components/ui';
import { useRealtimeInserts } from '@/shared/hooks/useRealtimeInserts';
import { timeAgo } from '@/shared/lib/time';
import { toast } from '@/shared/store/ui.store';
import { minTouchTarget, useTheme } from '@/theme';

import { groupsRepository } from '../api/groups.repository';
import type { GroupMessage } from '../types/chats.types';

export function GroupChatScreen() {
  const { t } = useTranslation();
  const { colors, spacing, radius } = useTheme();
  const insets = useSafeAreaInsets();
  const queryClient = useQueryClient();
  const myId = useAuthStore((s) => s.profile?.id);
  const { groupId } = useLocalSearchParams<{ groupId: string }>();
  const [draft, setDraft] = useState('');
  const [asAnnouncement, setAsAnnouncement] = useState(false);
  const BackIcon = I18nManager.isRTL ? ArrowRight : ArrowLeft;

  const group = useQuery({
    queryKey: qk.chats.group(groupId ?? ''),
    queryFn: () => groupsRepository.getGroup(groupId!),
    enabled: !!groupId,
  });

  const messages = useInfiniteQuery({
    queryKey: qk.chats.groupMessages(groupId ?? ''),
    queryFn: ({ pageParam }) => groupsRepository.messages(groupId!, pageParam ?? undefined),
    initialPageParam: null as string | null,
    getNextPageParam: (lastPage) => lastPage.nextCursor,
    enabled: !!groupId,
  });

  const items = useMemo(
    () => messages.data?.pages.flatMap((page) => page.items) ?? [],
    [messages.data],
  );

  const refreshMessages = () =>
    queryClient.invalidateQueries({ queryKey: qk.chats.groupMessages(groupId ?? '') });

  useRealtimeInserts(
    'group_messages',
    `group_id=eq.${groupId}`,
    () => {
      refreshMessages();
      groupsRepository.markRead(groupId!);
    },
    !!groupId,
  );

  useEffect(() => {
    if (groupId) groupsRepository.markRead(groupId);
  }, [groupId]);

  const isAdmin = group.data?.myRole === 'owner' || group.data?.myRole === 'admin';

  const send = useMutation({
    mutationFn: (body: string) =>
      groupsRepository.sendMessage(groupId!, body, asAnnouncement && isAdmin ? 'announcement' : 'text'),
    onMutate: () => setDraft(''),
    onSuccess: () => {
      setAsAnnouncement(false);
      refreshMessages();
    },
    onError: (error, body) => {
      setDraft(body);
      toast.error(t(error instanceof AppError ? error.messageKey : 'errors.generic'));
    },
  });

  const leave = useMutation({
    mutationFn: () => groupsRepository.leave(groupId!),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: qk.chats.myGroups });
      router.back();
    },
    onError: () => toast.error(t('errors.generic')),
  });

  const showInfo = () => {
    const lines = [
      group.data?.description,
      group.data?.inviteCode
        ? t('chats.inviteCodeLine', { code: group.data.inviteCode })
        : undefined,
      t('chats.memberCount', { count: group.data?.membersCount ?? 0 }),
    ]
      .filter(Boolean)
      .join('\n\n');
    Alert.alert(group.data?.name ?? '', lines, [
      { text: t('chats.leaveGroup'), style: 'destructive', onPress: () => leave.mutate() },
      { text: t('common.done'), style: 'cancel' },
    ]);
  };

  const renderMessage = ({ item }: { item: GroupMessage }) => {
    if (item.kind === 'announcement') {
      return (
        <View
          style={{
            backgroundColor: colors.primaryTint,
            borderWidth: 1,
            borderColor: colors.primaryTintBorder,
            borderRadius: radius.md,
            padding: spacing.sm,
            marginBottom: spacing.xs,
            gap: 4,
          }}
        >
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <Megaphone size={14} color={colors.primaryText} strokeWidth={2} />
            <Text variant="caption" color="primaryText">
              {t('chats.announcement')} · {item.sender.fullName || item.sender.username}
            </Text>
          </View>
          <Text variant="callout">{item.body ?? ''}</Text>
        </View>
      );
    }

    const isMine = item.sender.id === myId;
    return (
      <View
        style={{
          flexDirection: 'row',
          justifyContent: isMine ? 'flex-end' : 'flex-start',
          gap: spacing.xs,
          marginBottom: spacing.xs,
        }}
      >
        {!isMine ? (
          <Avatar uri={item.sender.avatarUrl} name={item.sender.fullName || item.sender.username} size={24} />
        ) : null}
        <View
          style={{
            maxWidth: '75%',
            backgroundColor: isMine ? colors.primary : colors.bgSurface,
            borderWidth: isMine ? 0 : 1,
            borderColor: colors.borderSubtle,
            borderRadius: radius.lg,
            borderBottomRightRadius: isMine ? radius.xs : radius.lg,
            borderBottomLeftRadius: isMine ? radius.lg : radius.xs,
            paddingHorizontal: spacing.md,
            paddingVertical: spacing.xs,
          }}
        >
          {!isMine ? (
            <Text variant="caption" color="primaryText">
              {item.sender.fullName || item.sender.username}
            </Text>
          ) : null}
          <Text variant="body" color={isMine ? 'textInverse' : 'textPrimary'}>
            {item.body ?? t('chats.deletedMessage')}
          </Text>
          <Text
            variant="caption"
            color={isMine ? 'textInverse' : 'textTertiary'}
            style={{ opacity: 0.7, alignSelf: 'flex-end' }}
          >
            {timeAgo(item.createdAt)}
          </Text>
        </View>
      </View>
    );
  };

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: colors.bgCanvas }}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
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
        <View style={{ flex: 1 }}>
          <Text variant="title3" numberOfLines={1}>
            {group.data?.name ?? ''}
          </Text>
          <Text variant="caption" color="textTertiary">
            {t('chats.memberCount', { count: group.data?.membersCount ?? 0 })}
          </Text>
        </View>
        <PressableScale onPress={showInfo} accessibilityLabel={t('chats.groupInfo')} hitSlop={8}>
          <Info size={20} color={colors.textSecondary} strokeWidth={2} />
        </PressableScale>
      </View>

      {/* Messages */}
      {messages.isPending ? (
        <View style={{ padding: spacing.gutter, gap: spacing.md }}>
          <SkeletonRow />
          <SkeletonRow />
        </View>
      ) : (
        <FlatList
          data={items}
          inverted
          keyExtractor={(item) => item.id}
          renderItem={renderMessage}
          contentContainerStyle={{ padding: spacing.gutter, flexGrow: 1 }}
          onEndReached={() => {
            if (messages.hasNextPage && !messages.isFetchingNextPage) messages.fetchNextPage();
          }}
          onEndReachedThreshold={0.4}
          ListFooterComponent={
            messages.isFetchingNextPage ? (
              <ActivityIndicator color={colors.primary} style={{ paddingVertical: spacing.sm }} />
            ) : null
          }
          ListEmptyComponent={
            <View style={{ flex: 1, justifyContent: 'center', transform: [{ scaleY: -1 }] }}>
              <Text variant="callout" color="textTertiary" align="center">
                {t('chats.groupEmptyHint')}
              </Text>
            </View>
          }
        />
      )}

      {/* Composer */}
      <View
        style={{
          paddingHorizontal: spacing.gutter,
          paddingBottom: insets.bottom + spacing.xs,
          paddingTop: spacing.xs,
          gap: spacing.xxs,
        }}
      >
        {isAdmin ? (
          <PressableScale
            onPress={() => setAsAnnouncement((v) => !v)}
            accessibilityLabel={t('chats.announcement')}
            style={{
              alignSelf: 'flex-start',
              flexDirection: 'row',
              alignItems: 'center',
              gap: 6,
              paddingHorizontal: spacing.sm,
              paddingVertical: 4,
              borderRadius: radius.full,
              borderWidth: 1.5,
              borderColor: asAnnouncement ? colors.primary : colors.borderSubtle,
              backgroundColor: asAnnouncement ? colors.primaryTint : colors.bgSurface,
            }}
          >
            <Megaphone
              size={13}
              color={asAnnouncement ? colors.primaryText : colors.textTertiary}
              strokeWidth={2}
            />
            <Text variant="caption" color={asAnnouncement ? 'primaryText' : 'textTertiary'}>
              {t('chats.announcement')}
            </Text>
          </PressableScale>
        ) : null}
        <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: spacing.xs }}>
          <View
            style={{
              flex: 1,
              backgroundColor: colors.bgSunken,
              borderRadius: radius.lg,
              borderWidth: 1.5,
              borderColor: colors.borderSubtle,
              paddingHorizontal: spacing.md,
              maxHeight: 110,
            }}
          >
            <TextInput
              value={draft}
              onChangeText={setDraft}
              placeholder={t('chats.messagePlaceholder')}
              placeholderTextColor={colors.textTertiary}
              multiline
              style={{
                color: colors.textPrimary,
                fontSize: 15,
                fontFamily: 'Inter_400Regular',
                paddingVertical: 11,
              }}
              accessibilityLabel={t('chats.messagePlaceholder')}
            />
          </View>
          <PressableScale
            onPress={() => {
              if (draft.trim()) send.mutate(draft.trim());
            }}
            disabled={!draft.trim() || send.isPending}
            accessibilityLabel={t('library.send')}
            style={{
              width: 46,
              height: 46,
              borderRadius: 23,
              backgroundColor: colors.primary,
              alignItems: 'center',
              justifyContent: 'center',
              opacity: draft.trim() && !send.isPending ? 1 : 0.5,
            }}
          >
            <Send size={19} color={colors.textInverse} strokeWidth={2} />
          </PressableScale>
        </View>
      </View>
    </KeyboardAvoidingView>
  );
}
