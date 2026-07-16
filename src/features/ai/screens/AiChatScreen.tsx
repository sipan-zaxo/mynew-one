import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import * as DocumentPicker from 'expo-document-picker';
import { router, useLocalSearchParams } from 'expo-router';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  FileText,
  GraduationCap,
  Paperclip,
  Send,
  Square,
} from 'lucide-react-native';
import { useCallback, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  I18nManager,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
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
import { documentsRepository } from '../api/documents.repository';
import { studyRepository } from '../api/study.repository';
import { MessageBubble } from '../components/MessageBubble';
import type { AiMessage, AiMode, AiSource } from '../types/ai.types';

const PICKER_MIME_TYPES = [
  'application/pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'text/plain',
  'text/markdown',
  'image/jpeg',
  'image/png',
  'image/webp',
];
const MAX_FILE_BYTES = 20 * 1024 * 1024;

interface LocalTurn {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  sources?: AiSource[];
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
  const [streamSources, setStreamSources] = useState<AiSource[]>([]);
  const [uploading, setUploading] = useState(false);
  const abortRef = useRef<AbortController | null>(null);
  const listRef = useRef<FlatList>(null);
  const BackIcon = I18nManager.isRTL ? ArrowRight : ArrowLeft;

  const persisted = useQuery({
    queryKey: qk.ai.messages(conversationId ?? 'new'),
    queryFn: () => aiRepository.getMessages(conversationId!),
    enabled: !!conversationId,
  });

  // Attached documents; keeps polling while any is still processing.
  const documents = useQuery({
    queryKey: qk.ai.documents(conversationId ?? 'new'),
    queryFn: () => documentsRepository.listForConversation(conversationId!),
    enabled: !!conversationId,
    refetchInterval: (query) =>
      query.state.data?.some((d) => d.status === 'processing') ? 2500 : false,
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
    setStreamSources([]);

    const controller = new AbortController();
    abortRef.current = controller;
    let acc = '';
    let turnSources: AiSource[] = [];

    try {
      await streamChat({
        message,
        conversationId: conversationId ?? undefined,
        mode: params.mode ?? 'chat',
        signal: controller.signal,
        onEvent: (event) => {
          if (event.type === 'meta') setConversationId(event.conversationId);
          if (event.type === 'sources') {
            turnSources = event.sources;
            setStreamSources(event.sources);
          }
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
        {
          id: `local-assistant-${Date.now()}`,
          role: 'assistant',
          content: acc,
          sources: turnSources.length > 0 ? turnSources : undefined,
        },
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
      setStreamSources([]);
      abortRef.current = null;
    }
  }, [draft, isStreaming, conversationId, params.mode, queryClient, t]);

  const stop = () => abortRef.current?.abort();

  const attach = useCallback(async () => {
    if (uploading || isStreaming) return;
    const result = await DocumentPicker.getDocumentAsync({
      type: PICKER_MIME_TYPES,
      copyToCacheDirectory: true,
      multiple: false,
    });
    if (result.canceled || !result.assets?.[0]) return;
    const asset = result.assets[0];
    if ((asset.size ?? 0) > MAX_FILE_BYTES) {
      toast.error(t('ai.fileTooLarge'));
      return;
    }

    setUploading(true);
    try {
      const uploaded = await documentsRepository.upload(
        { uri: asset.uri, name: asset.name, mimeType: asset.mimeType ?? 'application/pdf' },
        conversationId ?? undefined,
      );
      setConversationId(uploaded.conversationId);
      queryClient.invalidateQueries({ queryKey: qk.ai.documents(uploaded.conversationId) });
      queryClient.invalidateQueries({ queryKey: qk.ai.conversations });
    } catch (error) {
      toast.error(t(error instanceof AppError ? error.messageKey : 'errors.generic'));
    } finally {
      setUploading(false);
    }
  }, [uploading, isStreaming, conversationId, queryClient, t]);

  const generateStudy = useMutation({
    mutationFn: (type: 'flashcards' | 'quiz') =>
      studyRepository.generate({ type, conversationId: conversationId! }),
    onSuccess: (result) => {
      queryClient.invalidateQueries({
        queryKey: result.type === 'flashcards' ? qk.ai.decks : qk.ai.quizzes,
      });
      queryClient.invalidateQueries({ queryKey: qk.ai.usage });
      if (result.type === 'flashcards') {
        router.push({ pathname: '/ai/deck/[deckId]', params: { deckId: result.id } });
      } else {
        router.push({ pathname: '/ai/quiz/[quizId]', params: { quizId: result.id } });
      }
    },
    onError: (error) =>
      toast.error(t(error instanceof AppError ? error.messageKey : 'errors.generic')),
  });

  const openStudyTools = () => {
    Alert.alert(t('ai.studyToolsTitle'), t('ai.studyToolsBody'), [
      { text: t('ai.makeFlashcards'), onPress: () => generateStudy.mutate('flashcards') },
      { text: t('ai.makeQuiz'), onPress: () => generateStudy.mutate('quiz') },
      { text: t('common.cancel'), style: 'cancel' },
    ]);
  };

  const canUseStudyTools = !!conversationId && messages.length > 0 && !isStreaming;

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
        {canUseStudyTools ? (
          <PressableScale
            onPress={openStudyTools}
            disabled={generateStudy.isPending}
            accessibilityLabel={t('ai.studyToolsTitle')}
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
            {generateStudy.isPending ? (
              <ActivityIndicator size="small" color={colors.primary} />
            ) : (
              <GraduationCap size={20} color={colors.textPrimary} strokeWidth={2} />
            )}
          </PressableScale>
        ) : null}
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
              <MessageBubble role={item.role} content={item.content} sources={item.sources} />
            </View>
          )}
          contentContainerStyle={{ padding: spacing.gutter, flexGrow: 1 }}
          ListFooterComponent={
            isStreaming ? (
              <View style={{ paddingBottom: spacing.sm }}>
                <MessageBubble
                  role="assistant"
                  content={streamingText ?? ''}
                  streaming
                  sources={streamSources.length > 0 ? streamSources : undefined}
                />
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

      {/* Attached documents */}
      {(documents.data?.length ?? 0) > 0 || uploading ? (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{
            gap: spacing.xs,
            paddingHorizontal: spacing.gutter,
            paddingBottom: spacing.xxs,
          }}
        >
          {documents.data?.map((doc) => (
            <View
              key={doc.id}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 6,
                backgroundColor: colors.bgSurface,
                borderWidth: 1,
                borderColor: doc.status === 'failed' ? colors.danger : colors.borderSubtle,
                borderRadius: radius.full,
                paddingHorizontal: spacing.sm,
                paddingVertical: 6,
              }}
            >
              <FileText size={13} color={colors.textTertiary} strokeWidth={2} />
              <Text variant="caption" color="textSecondary" numberOfLines={1} style={{ maxWidth: 140 }}>
                {doc.title}
              </Text>
              {doc.status === 'processing' ? (
                <ActivityIndicator size="small" color={colors.primary} />
              ) : doc.status === 'ready' ? (
                <CheckCircle2 size={14} color={colors.success} strokeWidth={2} />
              ) : (
                <AlertCircle size={14} color={colors.danger} strokeWidth={2} />
              )}
            </View>
          ))}
          {uploading ? (
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 6,
                backgroundColor: colors.bgSurface,
                borderWidth: 1,
                borderColor: colors.borderSubtle,
                borderRadius: radius.full,
                paddingHorizontal: spacing.sm,
                paddingVertical: 6,
              }}
            >
              <ActivityIndicator size="small" color={colors.primary} />
              <Text variant="caption" color="textSecondary">
                {t('ai.uploading')}
              </Text>
            </View>
          ) : null}
        </ScrollView>
      ) : null}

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
        <PressableScale
          onPress={attach}
          disabled={uploading || isStreaming}
          accessibilityLabel={t('ai.attachDocument')}
          style={{
            width: 48,
            height: 48,
            borderRadius: 24,
            backgroundColor: colors.bgSurface,
            borderWidth: 1,
            borderColor: colors.borderSubtle,
            alignItems: 'center',
            justifyContent: 'center',
            opacity: uploading || isStreaming ? 0.5 : 1,
          }}
        >
          <Paperclip size={19} color={colors.textSecondary} strokeWidth={2} />
        </PressableScale>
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
