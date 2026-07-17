import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { FileText } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { AuthScaffold } from '@/features/auth/components/AuthScaffold';
import { qk } from '@/lib/query/keys';
import { Badge, Card, EmptyState, SkeletonRow, Text } from '@/shared/components/ui';
import { timeAgo } from '@/shared/lib/time';
import { moduleAccents, useTheme } from '@/theme';

import { jobsRepository, type ApplicationStatus } from '../api/jobs.repository';

const STATUS_TONES: Record<ApplicationStatus, 'primary' | 'success' | 'warning' | 'danger' | 'neutral'> = {
  applied: 'neutral',
  viewed: 'primary',
  shortlisted: 'warning',
  rejected: 'danger',
  hired: 'success',
};

export function MyApplicationsScreen() {
  const { t } = useTranslation();
  const { spacing } = useTheme();

  const applications = useQuery({
    queryKey: qk.jobs.applications,
    queryFn: jobsRepository.myApplications,
  });

  return (
    <AuthScaffold title={t('jobs.myApplications')}>
      {applications.isPending ? (
        <View style={{ gap: spacing.sm }}>
          <SkeletonRow />
          <SkeletonRow />
        </View>
      ) : (applications.data ?? []).length === 0 ? (
        <View style={{ height: 280 }}>
          <EmptyState
            art={<FileText size={40} color={moduleAccents.jobs} strokeWidth={1.5} />}
            title={t('jobs.noApplications')}
            body={t('jobs.noApplicationsBody')}
          />
        </View>
      ) : (
        <View style={{ gap: spacing.xs }}>
          {applications.data!.map((application) => (
            <Card
              key={application.id}
              onPress={() =>
                router.push({ pathname: '/jobs/[jobId]', params: { jobId: application.jobId } })
              }
              style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}
            >
              <View style={{ flex: 1 }}>
                <Text variant="subhead" numberOfLines={1}>
                  {application.jobTitle}
                </Text>
                <Text variant="caption" color="textTertiary">
                  {application.companyName} · {timeAgo(application.createdAt)}
                </Text>
              </View>
              <Badge
                label={t(`jobs.statuses.${application.status}`)}
                tone={STATUS_TONES[application.status]}
              />
            </Card>
          ))}
        </View>
      )}
    </AuthScaffold>
  );
}
