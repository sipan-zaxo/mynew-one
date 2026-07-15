import { useQuery, useQueryClient } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { ArrowLeft, ArrowRight, Send, Square } from 'lucide-react-native';
import { useCallback, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  FlatList,
  I18nManager,
  KeyboardAvoidingView,
  Platform,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppError } from '@/lib/errors';
import { qk } from '@/lib/query/keys';
import { PressableScale, SkeletonRow, Text } from '@/shared/components/ui';
import { toast } from '@/shared/store/ui.store';
import { minTouchTarget, useTheme } from '@/theme';

import { aiRepository } from '../api/ai.repository';
import { streamChat } from '../api/chat.stream';
import { MessageBubble } from '../components/MessageBubble';
import type { AiMessage, AiMode } from '../types/ai.types';

interface LocalTurn {
  id: string;
  role: 'user' | 'assistant';
  content: string;
}

export function AiChatScreen() {
  const { t } = useTranslation();
  const { colors, spacing, radius } = useTheme();
  const insets = useSafeAreaInsets();
  const queryClient = useQueryClient();
  const params = useLocalSearchParams<{ id?: string; mode?: AiMode; prompt?: string }>();

  const [conversationId, setConversationId] = useState<string | null>(params.id ?? null);
  const [draft, setDraft] = useState(params.prompt ?? '');
  const [pendingTurns, setPendingTurns] = useState<LocalTurn[]>([]);
  const [streamingText, setStreamingText] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const listRef = useRef<FlatList>(null);
  const BackIcon = I18nManager.isRTL ? ArrowRight : ArrowLeft;

  const persisted = useQuery({
    queryKey: qk.ai.messages(conversationId ?? 'new'),
    queryFn: () => aiRepository.getMessages(conversationId!),
    enabled: !!conversationId,
  });

  // Persisted history + optimistic turns of the in-flight exchange.
  const messages: LocalTurn[] = [
    ...(persisted.data ?? []).map((m: AiMessage) => ({
      id: m.id,
      role: m.role,
      content: m.content,
    })),
    ...pendingTurns,
  ];

  const isStreaming = streamingText !== null;

  const send = useCallback(async () => {
    const message = draft.trim();
    if (!message || isStreaming) return;

    setDraft('');
    setPendingTurns((turns) => [...turns, { id: `local-user-${Date.now()}`, role: 'user', content: message }]);
    setStreamingText('');

    const controller = new AbortController();
    abortRef.current = controller;
    let acc = '';

    try {
      await streamChat({
        message,
        conversationId: conversationId ?? undefined,
        mode: params.mode ?? 'chat',
        signal: controller.signal,
        onEvent: (event) => {
          if (event.type === 'meta') setConversationId(event.conversationId);
          if (event.type === 'token') {
            acc += event.content;
            setStreamingText(acc);
          }
          if (event.type === 'error') throw new AppError('SERVER', 'errors.generic');
        },
      });
      // Turn complete: fold the exchange into local turns until refetch replaces it.
      setPendingTurns((turns) => [
        ...turns,
        { id: `local-assistant-${Date.now()}`, role: 'assistant', content: acc },
      ]);
      queryClient.invalidateQueries({ queryKey: qk.ai.conversations });
      queryClient.invalidateQueries({ queryKey: qk.ai.usage });
    } catch (error) {
      if (!controller.signal.aborted) {
        toast.error(t(error instanceof AppError ? error.messageKey : 'errors.generic'));
        // Restore the draft so the user can retry.
        setDraft(message);
        setPendingTurns((turns) => turns.filter((turn) => turn.content !== message));
      } else if (acc) {
        setPendingTurns((turns) => [
          ...turns,
          { id: `local-assistant-${Date.now()}`, role: 'assistant', content: acc },
        ]);
      }
    } finally {
      setStreamingText(null);
      abortRef.current = null;
    }
  }, [draft, isStreaming, conversationId, params.mode, queryClient, t]);

  const stop = () => abortRef.current?.abort();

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
        <Text variant="title3" numberOfLines={1} style={{ flex: 1 }}>
          {params.mode && params.mode !== 'chat' ? t(`ai.modes.${params.mode}`) : t('ai.title')}
        </Text>
      </View>

      {/* Messages */}
      {conversationId && persisted.isPending ? (
        <View style={{ padding: spacing.gutter, gap: spacing.md }}>
          <SkeletonRow />
          <SkeletonRow />
        </View>
      ) : (
        <FlatList
          ref={listRef}
          data={messages}
          keyExtractor={(item) => item.id}
          renderItem={({ item }) => (
            <View style={{ paddingBottom: spacing.sm }}>
              <MessageBubble role={item.role} content={item.content} />
            </View>
          )}
          contentContainerStyle={{ padding: spacing.gutter, flexGrow: 1 }}
          ListFooterComponent={
            isStreaming ? (
              <View style={{ paddingBottom: spacing.sm }}>
                <MessageBubble role="assistant" content={streamingText ?? ''} streaming />
              </View>
            ) : null
          }
          ListEmptyComponent={
            !isStreaming ? (
              <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
                <Text variant="callout" color="textTertiary" align="center">
                  {t('ai.emptyHint')}
                </Text>
              </View>
            ) : null
          }
          onContentSizeChange={() => listRef.current?.scrollToEnd({ animated: true })}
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
            maxHeight: 120,
          }}
        >
          <TextInput
            value={draft}
            onChangeText={setDraft}
            placeholder={t('ai.composerPlaceholder')}
            placeholderTextColor={colors.textTertiary}
            multiline
            style={{
              color: colors.textPrimary,
              fontSize: 16,
              fontFamily: 'Inter_400Regular',
              paddingVertical: 12,
            }}
            editable={!isStreaming}
            accessibilityLabel={t('ai.composerPlaceholder')}
          />
        </View>
        {isStreaming ? (
          <PressableScale
            onPress={stop}
            accessibilityLabel={t('ai.stop')}
            style={{
              width: 48,
              height: 48,
              borderRadius: 24,
              backgroundColor: colors.danger,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Square size={18} color={colors.textInverse} fill={colors.textInverse} />
          </PressableScale>
        ) : (
          <PressableScale
            onPress={send}
            disabled={!draft.trim()}
            accessibilityLabel={t('library.send')}
            style={{
              width: 48,
              height: 48,
              borderRadius: 24,
              backgroundColor: colors.primary,
              alignItems: 'center',
              justifyContent: 'center',
              opacity: draft.trim() ? 1 : 0.5,
            }}
          >
            <Send size={20} color={colors.textInverse} strokeWidth={2} />
          </PressableScale>
        )}
      </View>
    </KeyboardAvoidingView>
  );
}
