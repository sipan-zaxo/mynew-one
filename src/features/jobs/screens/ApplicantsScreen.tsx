import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocalSearchParams } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { FileText, Users } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { AuthScaffold } from '@/features/auth/components/AuthScaffold';
import { qk } from '@/lib/query/keys';
import { Avatar, Button, Card, Chip, EmptyState, SkeletonRow, Text } from '@/shared/components/ui';
import { timeAgo } from '@/shared/lib/time';
import { toast } from '@/shared/store/ui.store';
import { moduleAccents, useTheme } from '@/theme';

import { jobsRepository, type ApplicationStatus } from '../api/jobs.repository';

const NEXT_STATUSES: ApplicationStatus[] = ['viewed', 'shortlisted', 'rejected', 'hired'];

export function ApplicantsScreen() {
  const { t } = useTranslation();
  const { colors, spacing } = useTheme();
  const queryClient = useQueryClient();
  const { jobId } = useLocalSearchParams<{ jobId: string }>();

  const applicants = useQuery({
    queryKey: qk.jobs.applicants(jobId ?? ''),
    queryFn: () => jobsRepository.applicants(jobId!),
    enabled: !!jobId,
  });

  const setStatus = useMutation({
    mutationFn: ({ id, status }: { id: string; status: ApplicationStatus }) =>
      jobsRepository.setApplicationStatus(id, status),
    onSettled: () => queryClient.invalidateQueries({ queryKey: qk.jobs.applicants(jobId ?? '') }),
    onError: () => toast.error(t('errors.generic')),
  });

  const openResume = async (path: string) => {
    try {
      const url = await jobsRepository.resumeUrl(path);
      await WebBrowser.openBrowserAsync(url);
    } catch {
      toast.error(t('errors.generic'));
    }
  };

  return (
    <AuthScaffold title={t('jobs.applicantsTitle')}>
      {applicants.isPending ? (
        <View style={{ gap: spacing.sm }}>
          <SkeletonRow />
          <SkeletonRow />
        </View>
      ) : (applicants.data ?? []).length === 0 ? (
        <View style={{ height: 280 }}>
          <EmptyState
            art={<Users size={40} color={moduleAccents.jobs} strokeWidth={1.5} />}
            title={t('jobs.noApplicants')}
            body={t('jobs.noApplicantsBody')}
          />
        </View>
      ) : (
        <View style={{ gap: spacing.sm }}>
          {applicants.data!.map((applicant) => (
            <Card key={applicant.id} style={{ gap: spacing.xs }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
                <Avatar uri={applicant.avatarUrl} name={applicant.name || applicant.username} size={40} />
                <View style={{ flex: 1 }}>
                  <Text variant="subhead" numberOfLines={1}>
                    {applicant.name || applicant.username}
                  </Text>
                  <Text variant="caption" color="textTertiary">
                    {timeAgo(applicant.createdAt)}
                  </Text>
                </View>
                {applicant.resumePath ? (
                  <Button
                    label={t('jobs.resume')}
                    variant="secondary"
                    size="sm"
                    leftIcon={<FileText size={14} color={colors.primaryText} strokeWidth={2} />}
                    onPress={() => openResume(applicant.resumePath!)}
                  />
                ) : null}
              </View>
              {applicant.coverNote ? (
                <Text variant="footnote" color="textSecondary">
                  {applicant.coverNote}
                </Text>
              ) : null}
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xxs }}>
                {NEXT_STATUSES.map((status) => (
                  <Chip
                    key={status}
                    label={t(`jobs.statuses.${status}`)}
                    selected={applicant.status === status}
                    onPress={() => setStatus.mutate({ id: applicant.id, status })}
                  />
                ))}
              </View>
            </Card>
          ))}
        </View>
      )}
    </AuthScaffold>
  );
}
