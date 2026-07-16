import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { ArrowLeft, ArrowRight, Send } from 'lucide-react-native';
import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  ActivityIndicator,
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

import { dmRepository } from '../api/dm.repository';
import type { DmMessage } from '../types/chats.types';

export function DmChatScreen() {
  const { t } = useTranslation();
  const { colors, spacing, radius } = useTheme();
  const insets = useSafeAreaInsets();
  const queryClient = useQueryClient();
  const myId = useAuthStore((s) => s.profile?.id);
  const { conversationId } = useLocalSearchParams<{ conversationId: string }>();
  const [draft, setDraft] = useState('');
  const BackIcon = I18nManager.isRTL ? ArrowRight : ArrowLeft;

  const other = useQuery({
    queryKey: qk.chats.dmOther(conversationId ?? ''),
    queryFn: () => dmRepository.otherParticipant(conversationId!),
    enabled: !!conversationId,
  });

  const messages = useInfiniteQuery({
    queryKey: qk.chats.dmMessages(conversationId ?? ''),
    queryFn: ({ pageParam }) => dmRepository.messages(conversationId!, pageParam ?? undefined),
    initialPageParam: null as string | null,
    getNextPageParam: (lastPage) => lastPage.nextCursor,
    enabled: !!conversationId,
  });

  const items = useMemo(
    () => messages.data?.pages.flatMap((page) => page.items) ?? [],
    [messages.data],
  );

  const refreshMessages = () => {
    queryClient.invalidateQueries({ queryKey: qk.chats.dmMessages(conversationId ?? '') });
    queryClient.invalidateQueries({ queryKey: qk.chats.conversations });
  };

  useRealtimeInserts(
    'messages',
    `conversation_id=eq.${conversationId}`,
    () => {
      refreshMessages();
      dmRepository.markRead(conversationId!);
    },
    !!conversationId,
  );

  useEffect(() => {
    if (conversationId) dmRepository.markRead(conversationId);
  }, [conversationId]);

  const send = useMutation({
    mutationFn: (body: string) => dmRepository.send(conversationId!, body),
    onMutate: () => setDraft(''),
    onSuccess: refreshMessages,
    onError: (error, body) => {
      setDraft(body);
      toast.error(t(error instanceof AppError ? error.messageKey : 'errors.generic'));
    },
  });

  const renderMessage = ({ item }: { item: DmMessage }) => {
    const isMine = item.senderId === myId;
    return (
      <View
        style={{
          alignSelf: isMine ? 'flex-end' : 'flex-start',
          maxWidth: '80%',
          backgroundColor: isMine ? colors.primary : colors.bgSurface,
          borderWidth: isMine ? 0 : 1,
          borderColor: colors.borderSubtle,
          borderRadius: radius.lg,
          borderBottomRightRadius: isMine ? radius.xs : radius.lg,
          borderBottomLeftRadius: isMine ? radius.lg : radius.xs,
          paddingHorizontal: spacing.md,
          paddingVertical: spacing.xs,
          marginBottom: spacing.xs,
        }}
      >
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
        <Avatar
          uri={other.data?.avatarUrl}
          name={other.data?.fullName || other.data?.username || '?'}
          size={32}
        />
        <Text variant="title3" numberOfLines={1} style={{ flex: 1 }}>
          {other.data?.fullName || other.data?.username || ''}
        </Text>
      </View>

      {/* Messages (inverted: newest at the bottom) */}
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
                {t('chats.dmEmptyHint')}
              </Text>
            </View>
          }
        />
      )}

      {/* Composer */}
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'flex-end',
          gap: spacing.xs,
          paddingHorizontal: spacing.gutter,
          paddingBottom: insets.bottom + spacing.xs,
          paddingTop: spacing.xs,
        }}
      >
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
    </KeyboardAvoidingView>
  );
}
