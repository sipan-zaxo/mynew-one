import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { Layers, Trash2 } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { AppError } from '@/lib/errors';
import { qk } from '@/lib/query/keys';
import { AuthScaffold } from '@/features/auth/components/AuthScaffold';
import { Card, EmptyState, PressableScale, SkeletonRow, Text } from '@/shared/components/ui';
import { toast } from '@/shared/store/ui.store';
import { moduleAccents, useTheme } from '@/theme';

import { studyRepository } from '../api/study.repository';
import { GenerateTopicCard } from '../components/GenerateTopicCard';

export function StudyDecksScreen() {
  const { t } = useTranslation();
  const { colors, spacing, radius } = useTheme();
  const queryClient = useQueryClient();

  const decks = useQuery({ queryKey: qk.ai.decks, queryFn: studyRepository.listDecks });

  const generate = useMutation({
    mutationFn: (topic: string) => studyRepository.generate({ type: 'flashcards', topic }),
    onSuccess: (result) => {
      queryClient.invalidateQueries({ queryKey: qk.ai.decks });
      queryClient.invalidateQueries({ queryKey: qk.ai.usage });
      router.push({ pathname: '/ai/deck/[deckId]', params: { deckId: result.id } });
    },
    onError: (error) =>
      toast.error(t(error instanceof AppError ? error.messageKey : 'errors.generic')),
  });

  const remove = useMutation({
    mutationFn: (id: string) => studyRepository.deleteDeck(id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: qk.ai.decks }),
    onError: () => toast.error(t('errors.generic')),
  });

  return (
    <AuthScaffold title={t('ai.decksTitle')} subtitle={t('ai.decksSubtitle')}>
      <View style={{ gap: spacing.lg }}>
        <GenerateTopicCard
          title={t('ai.newDeck')}
          placeholder={t('ai.topicPlaceholder')}
          pending={generate.isPending}
          onGenerate={(topic) => generate.mutate(topic)}
        />

        {decks.isPending ? (
          <View style={{ gap: spacing.sm }}>
            <SkeletonRow />
            <SkeletonRow />
          </View>
        ) : decks.isError ? (
          <Text variant="footnote" color="textTertiary" align="center">
            {t('errors.generic')}
          </Text>
        ) : decks.data.length === 0 ? (
          <View style={{ height: 240 }}>
            <EmptyState
              art={<Layers size={40} color={moduleAccents.ai} strokeWidth={1.5} />}
              title={t('ai.noDecksTitle')}
              body={t('ai.noDecksBody')}
            />
          </View>
        ) : (
          <View style={{ gap: spacing.xs }}>
            {decks.data.map((deck) => (
              <Card
                key={deck.id}
                onPress={() =>
                  router.push({ pathname: '/ai/deck/[deckId]', params: { deckId: deck.id } })
                }
                style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}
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
                <View style={{ flex: 1 }}>
                  <Text variant="subhead" numberOfLines={1}>
                    {deck.title}
                  </Text>
                  <Text variant="caption" color="textTertiary">
                    {t('ai.cardCount', { count: deck.cardCount })}
                  </Text>
                </View>
                <PressableScale
                  onPress={() => remove.mutate(deck.id)}
                  accessibilityLabel={t('common.cancel')}
                  hitSlop={8}
                >
                  <Trash2 size={16} color={colors.textTertiary} />
                </PressableScale>
              </Card>
            ))}
          </View>
        )}
      </View>
    </AuthScaffold>
  );
}
