import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import {
  Bot,
  Calculator,
  Code,
  Languages,
  Layers,
  ListChecks,
  MessageSquarePlus,
  PenLine,
  Pin,
  Sparkles,
  Trash2,
  type LucideIcon,
} from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
import { ScrollView, View } from 'react-native';

import { useAuthStore } from '@/features/auth';
import { AuthScaffold } from '@/features/auth/components/AuthScaffold';
import { qk } from '@/lib/query/keys';
import { Button, Card, EmptyState, PressableScale, Text } from '@/shared/components/ui';
import { toast } from '@/shared/store/ui.store';
import { moduleAccents, useTheme } from '@/theme';

import { aiRepository } from '../api/ai.repository';
import type { AiMode } from '../types/ai.types';

const MODES: { mode: AiMode; icon: LucideIcon }[] = [
  { mode: 'translate', icon: Languages },
  { mode: 'rewrite', icon: PenLine },
  { mode: 'code', icon: Code },
  { mode: 'math', icon: Calculator },
  { mode: 'planner', icon: Sparkles },
];

const SUGGESTED_PROMPT_KEYS = ['ai.prompts.explain', 'ai.prompts.quiz', 'ai.prompts.plan'] as const;

export function AiHomeScreen() {
  const { t } = useTranslation();
  const { colors, spacing, radius } = useTheme();
  const status = useAuthStore((s) => s.status);
  const queryClient = useQueryClient();

  const conversations = useQuery({
    queryKey: qk.ai.conversations,
    queryFn: aiRepository.listConversations,
    enabled: status === 'signedIn',
  });

  const usage = useQuery({
    queryKey: qk.ai.usage,
    queryFn: aiRepository.todayUsage,
    enabled: status === 'signedIn',
  });

  const remove = useMutation({
    mutationFn: (id: string) => aiRepository.deleteConversation(id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: qk.ai.conversations }),
    onError: () => toast.error(t('errors.generic')),
  });

  const pin = useMutation({
    mutationFn: ({ id, pinned }: { id: string; pinned: boolean }) =>
      aiRepository.togglePin(id, pinned),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: qk.ai.conversations }),
  });

  if (status === 'guest') {
    return (
      <AuthScaffold title={t('ai.title')}>
        <View style={{ height: 320 }}>
          <EmptyState
            art={<Bot size={40} color={moduleAccents.ai} strokeWidth={1.5} />}
            title={t('auth.guestGateTitle')}
            body={t('auth.guestGateBody')}
          />
        </View>
      </AuthScaffold>
    );
  }

  return (
    <AuthScaffold title={t('ai.title')} subtitle={t('ai.subtitle')}>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ gap: spacing.lg }}>
        <Button
          label={t('ai.newChat')}
          variant="gradient"
          size="lg"
          fullWidth
          leftIcon={<MessageSquarePlus size={20} color="#FFFFFF" strokeWidth={2} />}
          onPress={() => router.push('/ai/chat')}
        />

        {/* Usage meter */}
        {usage.data ? (
          <Text variant="footnote" color="textTertiary" align="center" tabular>
            {t('ai.usageToday', { used: usage.data.messages, limit: usage.data.limit })}
          </Text>
        ) : null}

        {/* Modes */}
        <View style={{ gap: spacing.xs }}>
          <Text variant="title3">{t('ai.modesTitle')}</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
            {MODES.map(({ mode, icon: Icon }) => (
              <Card
                key={mode}
                onPress={() => router.push({ pathname: '/ai/chat', params: { mode } })}
                style={{ width: '30%', alignItems: 'center', gap: spacing.xs }}
              >
                <View
                  style={{
                    width: 40,
                    height: 40,
                    borderRadius: radius.sm,
                    backgroundColor: `${moduleAccents.ai}1F`,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <Icon size={20} color={moduleAccents.ai} strokeWidth={1.75} />
                </View>
                <Text variant="caption" color="textSecondary" numberOfLines={1}>
                  {t(`ai.modes.${mode}`)}
                </Text>
              </Card>
            ))}
          </View>
        </View>

        {/* Study tools */}
        <View style={{ gap: spacing.xs }}>
          <Text variant="title3">{t('ai.studyToolsSection')}</Text>
          <View style={{ flexDirection: 'row', gap: spacing.sm }}>
            <Card
              onPress={() => router.push('/ai/decks')}
              style={{ flex: 1, alignItems: 'center', gap: spacing.xs }}
            >
              <View
                style={{
                  width: 40,
                  height: 40,
                  borderRadius: radius.sm,
                  backgroundColor: `${moduleAccents.ai}1F`,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Layers size={20} color={moduleAccents.ai} strokeWidth={1.75} />
              </View>
              <Text variant="caption" color="textSecondary" numberOfLines={1}>
                {t('ai.decksTitle')}
              </Text>
            </Card>
            <Card
              onPress={() => router.push('/ai/quizzes')}
              style={{ flex: 1, alignItems: 'center', gap: spacing.xs }}
            >
              <View
                style={{
                  width: 40,
                  height: 40,
                  borderRadius: radius.sm,
                  backgroundColor: `${moduleAccents.ai}1F`,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <ListChecks size={20} color={moduleAccents.ai} strokeWidth={1.75} />
              </View>
              <Text variant="caption" color="textSecondary" numberOfLines={1}>
                {t('ai.quizzesTitle')}
              </Text>
            </Card>
          </View>
        </View>

        {/* Suggested prompts */}
        <View style={{ gap: spacing.xs }}>
          <Text variant="title3">{t('ai.promptsTitle')}</Text>
          {SUGGESTED_PROMPT_KEYS.map((key) => (
            <Card
              key={key}
              variant="outlined"
              onPress={() => router.push({ pathname: '/ai/chat', params: { prompt: t(key) } })}
            >
              <Text variant="callout" color="textSecondary">
                {t(key)}
              </Text>
            </Card>
          ))}
        </View>

        {/* Recent conversations */}
        <View style={{ gap: spacing.xs }}>
          <Text variant="title3">{t('ai.recentTitle')}</Text>
          {conversations.data?.length === 0 ? (
            <Text variant="footnote" color="textTertiary">
              {t('ai.noConversations')}
            </Text>
          ) : null}
          {conversations.data?.map((conv) => (
            <Card
              key={conv.id}
              onPress={() => router.push({ pathname: '/ai/chat', params: { id: conv.id } })}
              style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}
            >
              <View style={{ flex: 1 }}>
                <Text variant="subhead" numberOfLines={1}>
                  {conv.title}
                </Text>
                <Text variant="caption" color="textTertiary">
                  {conv.mode !== 'chat' ? `${t(`ai.modes.${conv.mode}`)} · ` : ''}
                  {new Date(conv.lastMessageAt).toLocaleDateString()}
                </Text>
              </View>
              <PressableScale
                onPress={() => pin.mutate({ id: conv.id, pinned: !conv.isPinned })}
                accessibilityLabel="Pin"
                hitSlop={8}
              >
                <Pin
                  size={16}
                  color={conv.isPinned ? colors.primary : colors.textTertiary}
                  fill={conv.isPinned ? colors.primary : 'transparent'}
                />
              </PressableScale>
              <PressableScale
                onPress={() => remove.mutate(conv.id)}
                accessibilityLabel={t('common.cancel')}
                hitSlop={8}
              >
                <Trash2 size={16} color={colors.textTertiary} />
              </PressableScale>
            </Card>
          ))}
        </View>
      </ScrollView>
    </AuthScaffold>
  );
}
