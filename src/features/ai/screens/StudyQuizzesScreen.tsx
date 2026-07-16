import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { ListChecks, Trash2 } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { AuthScaffold } from '@/features/auth/components/AuthScaffold';
import { AppError } from '@/lib/errors';
import { qk } from '@/lib/query/keys';
import { Badge, Card, EmptyState, PressableScale, SkeletonRow, Text } from '@/shared/components/ui';
import { toast } from '@/shared/store/ui.store';
import { moduleAccents, useTheme } from '@/theme';

import { studyRepository } from '../api/study.repository';
import { GenerateTopicCard } from '../components/GenerateTopicCard';

export function StudyQuizzesScreen() {
  const { t } = useTranslation();
  const { colors, spacing, radius } = useTheme();
  const queryClient = useQueryClient();

  const quizzes = useQuery({ queryKey: qk.ai.quizzes, queryFn: studyRepository.listQuizzes });

  const generate = useMutation({
    mutationFn: (topic: string) => studyRepository.generate({ type: 'quiz', topic }),
    onSuccess: (result) => {
      queryClient.invalidateQueries({ queryKey: qk.ai.quizzes });
      queryClient.invalidateQueries({ queryKey: qk.ai.usage });
      router.push({ pathname: '/ai/quiz/[quizId]', params: { quizId: result.id } });
    },
    onError: (error) =>
      toast.error(t(error instanceof AppError ? error.messageKey : 'errors.generic')),
  });

  const remove = useMutation({
    mutationFn: (id: string) => studyRepository.deleteQuiz(id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: qk.ai.quizzes }),
    onError: () => toast.error(t('errors.generic')),
  });

  return (
    <AuthScaffold title={t('ai.quizzesTitle')} subtitle={t('ai.quizzesSubtitle')}>
      <View style={{ gap: spacing.lg }}>
        <GenerateTopicCard
          title={t('ai.newQuiz')}
          placeholder={t('ai.topicPlaceholder')}
          pending={generate.isPending}
          onGenerate={(topic) => generate.mutate(topic)}
        />

        {quizzes.isPending ? (
          <View style={{ gap: spacing.sm }}>
            <SkeletonRow />
            <SkeletonRow />
          </View>
        ) : quizzes.isError ? (
          <Text variant="footnote" color="textTertiary" align="center">
            {t('errors.generic')}
          </Text>
        ) : quizzes.data.length === 0 ? (
          <View style={{ height: 240 }}>
            <EmptyState
              art={<ListChecks size={40} color={moduleAccents.ai} strokeWidth={1.5} />}
              title={t('ai.noQuizzesTitle')}
              body={t('ai.noQuizzesBody')}
            />
          </View>
        ) : (
          <View style={{ gap: spacing.xs }}>
            {quizzes.data.map((quiz) => (
              <Card
                key={quiz.id}
                onPress={() =>
                  router.push({ pathname: '/ai/quiz/[quizId]', params: { quizId: quiz.id } })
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
                  <ListChecks size={20} color={moduleAccents.ai} strokeWidth={1.75} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text variant="subhead" numberOfLines={1}>
                    {quiz.title}
                  </Text>
                  <Text variant="caption" color="textTertiary">
                    {t('ai.questionCount', { count: quiz.questionCount })}
                  </Text>
                </View>
                {quiz.lastScore !== null ? (
                  <Badge label={`${quiz.lastScore}/${quiz.questionCount}`} />
                ) : null}
                <PressableScale
                  onPress={() => remove.mutate(quiz.id)}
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
