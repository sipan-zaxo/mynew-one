import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { CheckCircle2, ListChecks, Trophy, XCircle } from 'lucide-react-native';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { AuthScaffold } from '@/features/auth/components/AuthScaffold';
import { qk } from '@/lib/query/keys';
import { Button, Card, EmptyState, PressableScale, SkeletonRow, Text } from '@/shared/components/ui';
import { moduleAccents, useTheme } from '@/theme';

import { studyRepository } from '../api/study.repository';

export function QuizPlayScreen() {
  const { t } = useTranslation();
  const { colors, spacing } = useTheme();
  const queryClient = useQueryClient();
  const { quizId } = useLocalSearchParams<{ quizId: string }>();

  const quiz = useQuery({
    queryKey: qk.ai.quiz(quizId ?? ''),
    queryFn: () => studyRepository.getQuiz(quizId!),
    enabled: !!quizId,
  });

  const [index, setIndex] = useState(0);
  const [selected, setSelected] = useState<number | null>(null);
  const [correctCount, setCorrectCount] = useState(0);
  const [finished, setFinished] = useState(false);

  const saveScore = useMutation({
    mutationFn: (score: number) => studyRepository.saveQuizScore(quizId!, score),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: qk.ai.quizzes }),
  });

  if (quiz.isPending) {
    return (
      <AuthScaffold title={t('ai.quizzesTitle')}>
        <View style={{ gap: spacing.sm }}>
          <SkeletonRow />
          <SkeletonRow />
        </View>
      </AuthScaffold>
    );
  }

  if (quiz.isError || !quiz.data || quiz.data.questions.length === 0) {
    return (
      <AuthScaffold title={t('ai.quizzesTitle')}>
        <View style={{ height: 280 }}>
          <EmptyState
            art={<ListChecks size={40} color={moduleAccents.ai} strokeWidth={1.5} />}
            title={t('ai.noQuizzesTitle')}
            body={t('errors.generic')}
            actionLabel={t('common.back')}
            onAction={() => router.back()}
          />
        </View>
      </AuthScaffold>
    );
  }

  const questions = quiz.data.questions;

  // ── Result ────────────────────────────────────────────────────────────────
  if (finished) {
    return (
      <AuthScaffold title={quiz.data.title}>
        <View style={{ gap: spacing.md }}>
          <Card style={{ alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.xl }}>
            <Trophy size={44} color={moduleAccents.ai} strokeWidth={1.5} />
            <Text variant="title1">
              {correctCount}/{questions.length}
            </Text>
            <Text variant="callout" color="textSecondary" align="center">
              {t('ai.quizDoneBody', {
                percent: Math.round((correctCount / questions.length) * 100),
              })}
            </Text>
          </Card>
          <Button
            label={t('ai.retry')}
            variant="secondary"
            fullWidth
            onPress={() => {
              setIndex(0);
              setSelected(null);
              setCorrectCount(0);
              setFinished(false);
            }}
          />
          <Button label={t('common.done')} fullWidth onPress={() => router.back()} />
        </View>
      </AuthScaffold>
    );
  }

  // ── Question ──────────────────────────────────────────────────────────────
  const question = questions[index];
  const answered = selected !== null;
  const isLast = index === questions.length - 1;

  const pick = (optionIndex: number) => {
    if (answered) return;
    setSelected(optionIndex);
    if (optionIndex === question.answerIndex) setCorrectCount((n) => n + 1);
  };

  const next = () => {
    if (isLast) {
      const finalScore = correctCount;
      saveScore.mutate(finalScore);
      setFinished(true);
    } else {
      setIndex((i) => i + 1);
      setSelected(null);
    }
  };

  return (
    <AuthScaffold title={quiz.data.title} subtitle={`${index + 1} / ${questions.length}`}>
      <View style={{ gap: spacing.md }}>
        <Text variant="title3">{question.question}</Text>

        <View style={{ gap: spacing.xs }}>
          {question.options.map((option, i) => {
            const isCorrect = answered && i === question.answerIndex;
            const isWrongPick = answered && i === selected && i !== question.answerIndex;
            return (
              <PressableScale key={i} onPress={() => pick(i)} disabled={answered}>
                <Card
                  variant="outlined"
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: spacing.sm,
                    borderColor: isCorrect
                      ? colors.success
                      : isWrongPick
                        ? colors.danger
                        : colors.borderSubtle,
                    backgroundColor: isCorrect
                      ? 'rgba(16, 185, 129, 0.10)'
                      : isWrongPick
                        ? 'rgba(239, 68, 68, 0.10)'
                        : undefined,
                  }}
                >
                  <Text variant="body" style={{ flex: 1 }}>
                    {option}
                  </Text>
                  {isCorrect ? (
                    <CheckCircle2 size={18} color={colors.success} strokeWidth={2} />
                  ) : isWrongPick ? (
                    <XCircle size={18} color={colors.danger} strokeWidth={2} />
                  ) : null}
                </Card>
              </PressableScale>
            );
          })}
        </View>

        {answered && question.explanation ? (
          <Card style={{ backgroundColor: colors.bgSunken }}>
            <Text variant="footnote" color="textSecondary">
              {question.explanation}
            </Text>
          </Card>
        ) : null}

        {answered ? (
          <Button
            label={isLast ? t('ai.finish') : t('ai.next')}
            variant="gradient"
            fullWidth
            onPress={next}
          />
        ) : null}
      </View>
    </AuthScaffold>
  );
}
