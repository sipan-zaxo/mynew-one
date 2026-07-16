import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { CheckCircle2, Layers } from 'lucide-react-native';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { AuthScaffold } from '@/features/auth/components/AuthScaffold';
import { qk } from '@/lib/query/keys';
import { Button, Card, EmptyState, PressableScale, SkeletonRow, Text } from '@/shared/components/ui';
import { toast } from '@/shared/store/ui.store';
import { moduleAccents, useTheme } from '@/theme';

import { studyRepository } from '../api/study.repository';
import type { AiCard, ReviewGrade } from '../types/ai.types';

export function DeckReviewScreen() {
  const { t } = useTranslation();
  const { colors, spacing } = useTheme();
  const queryClient = useQueryClient();
  const { deckId } = useLocalSearchParams<{ deckId: string }>();

  const cards = useQuery({
    queryKey: qk.ai.deckCards(deckId ?? ''),
    queryFn: () => studyRepository.getCards(deckId!),
    enabled: !!deckId,
  });

  // Session state — a queue snapshot taken when the user starts studying.
  const [queue, setQueue] = useState<AiCard[] | null>(null);
  const [index, setIndex] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const [reviewedCount, setReviewedCount] = useState(0);

  const review = useMutation({
    mutationFn: ({ card, grade }: { card: AiCard; grade: ReviewGrade }) =>
      studyRepository.reviewCard(card, grade),
    onError: () => toast.error(t('errors.generic')),
  });

  const dueCards = (cards.data ?? []).filter((c) => new Date(c.dueAt) <= new Date());

  const start = (all: boolean) => {
    const session = all ? (cards.data ?? []) : dueCards;
    setQueue(session);
    setIndex(0);
    setRevealed(false);
    setReviewedCount(0);
  };

  const grade = (g: ReviewGrade) => {
    if (!queue) return;
    const card = queue[index];
    review.mutate({ card, grade: g });
    setReviewedCount((n) => n + 1);
    // "Again" re-queues the card at the end of this session.
    if (g === 'again') setQueue((prev) => (prev ? [...prev, card] : prev));
    setIndex((i) => i + 1);
    setRevealed(false);
  };

  const finishSession = () => {
    queryClient.invalidateQueries({ queryKey: qk.ai.deckCards(deckId ?? '') });
    setQueue(null);
  };

  if (cards.isPending) {
    return (
      <AuthScaffold title={t('ai.decksTitle')}>
        <View style={{ gap: spacing.sm }}>
          <SkeletonRow />
          <SkeletonRow />
        </View>
      </AuthScaffold>
    );
  }

  if (cards.isError || !cards.data || cards.data.length === 0) {
    return (
      <AuthScaffold title={t('ai.decksTitle')}>
        <View style={{ height: 280 }}>
          <EmptyState
            art={<Layers size={40} color={moduleAccents.ai} strokeWidth={1.5} />}
            title={t('ai.noDecksTitle')}
            body={cards.isError ? t('errors.generic') : t('ai.noDecksBody')}
            actionLabel={t('common.back')}
            onAction={() => router.back()}
          />
        </View>
      </AuthScaffold>
    );
  }

  // ── Pre-session summary ─────────────────────────────────────────────────
  if (queue === null) {
    return (
      <AuthScaffold title={t('ai.reviewTitle')} subtitle={t('ai.reviewSubtitle')}>
        <View style={{ gap: spacing.md }}>
          <Card style={{ gap: spacing.xxs }}>
            <Text variant="title3">{t('ai.cardCount', { count: cards.data.length })}</Text>
            <Text variant="callout" color="textSecondary">
              {t('ai.dueCount', { count: dueCards.length })}
            </Text>
          </Card>
          <Button
            label={t('ai.studyDue', { count: dueCards.length })}
            variant="gradient"
            size="lg"
            fullWidth
            disabled={dueCards.length === 0}
            onPress={() => start(false)}
          />
          <Button
            label={t('ai.practiceAll')}
            variant="secondary"
            fullWidth
            onPress={() => start(true)}
          />
        </View>
      </AuthScaffold>
    );
  }

  // ── Session complete ────────────────────────────────────────────────────
  if (index >= queue.length) {
    return (
      <AuthScaffold title={t('ai.reviewTitle')}>
        <View style={{ height: 320 }}>
          <EmptyState
            art={<CheckCircle2 size={44} color={colors.success} strokeWidth={1.5} />}
            title={t('ai.sessionDoneTitle')}
            body={t('ai.sessionDoneBody', { count: reviewedCount })}
            actionLabel={t('common.done')}
            onAction={finishSession}
          />
        </View>
      </AuthScaffold>
    );
  }

  // ── Reviewing ───────────────────────────────────────────────────────────
  const card = queue[index];

  return (
    <AuthScaffold title={t('ai.reviewTitle')} subtitle={`${index + 1} / ${queue.length}`}>
      <View style={{ gap: spacing.lg }}>
        <PressableScale onPress={() => setRevealed(true)} disabled={revealed}>
          <Card style={{ minHeight: 220, justifyContent: 'center', gap: spacing.md }}>
            <Text variant="title3" align="center">
              {card.front}
            </Text>
            {revealed ? (
              <>
                <View style={{ height: 1, backgroundColor: colors.borderSubtle }} />
                <Text variant="body" color="textSecondary" align="center">
                  {card.back}
                </Text>
              </>
            ) : (
              <Text variant="footnote" color="textTertiary" align="center">
                {t('ai.tapToReveal')}
              </Text>
            )}
          </Card>
        </PressableScale>

        {revealed ? (
          <View style={{ flexDirection: 'row', gap: spacing.xs }}>
            <View style={{ flex: 1 }}>
              <Button label={t('ai.gradeAgain')} variant="danger" size="sm" fullWidth onPress={() => grade('again')} />
            </View>
            <View style={{ flex: 1 }}>
              <Button label={t('ai.gradeHard')} variant="secondary" size="sm" fullWidth onPress={() => grade('hard')} />
            </View>
            <View style={{ flex: 1 }}>
              <Button label={t('ai.gradeGood')} variant="primary" size="sm" fullWidth onPress={() => grade('good')} />
            </View>
            <View style={{ flex: 1 }}>
              <Button label={t('ai.gradeEasy')} variant="gradient" size="sm" fullWidth onPress={() => grade('easy')} />
            </View>
          </View>
        ) : null}
      </View>
    </AuthScaffold>
  );
}
