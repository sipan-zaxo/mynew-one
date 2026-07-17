import * as DocumentPicker from 'expo-document-picker';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { FileText, Users, XCircle } from 'lucide-react-native';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { TextInput, View } from 'react-native';

import { useAuthStore } from '@/features/auth';
import { AuthScaffold } from '@/features/auth/components/AuthScaffold';
import { AppError } from '@/lib/errors';
import { qk } from '@/lib/query/keys';
import { Badge, Button, Card, SkeletonRow, Text } from '@/shared/components/ui';
import { timeAgo } from '@/shared/lib/time';
import { toast } from '@/shared/store/ui.store';
import { useTheme } from '@/theme';

import { jobsRepository } from '../api/jobs.repository';
import { salaryLabel } from './JobsScreen';

export function JobDetailScreen() {
  const { t } = useTranslation();
  const { colors, spacing, radius } = useTheme();
  const queryClient = useQueryClient();
  const status = useAuthStore((s) => s.status);
  const myId = useAuthStore((s) => s.profile?.id);
  const { jobId } = useLocalSearchParams<{ jobId: string }>();

  const [resume, setResume] = useState<{ uri: string; name: string; mimeType: string } | null>(null);
  const [coverNote, setCoverNote] = useState('');

  const detail = useQuery({
    queryKey: qk.jobs.detail(jobId ?? ''),
    queryFn: () => jobsRepository.getById(jobId!),
    enabled: !!jobId,
  });

  const apply = useMutation({
    mutationFn: () => jobsRepository.apply(jobId!, { resume: resume!, coverNote: coverNote || undefined }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: qk.jobs.detail(jobId ?? '') });
      queryClient.invalidateQueries({ queryKey: qk.jobs.applications });
      toast.success(t('jobs.applied'));
    },
    onError: (error) =>
      toast.error(t(error instanceof AppError ? error.messageKey : 'errors.generic')),
  });

  const close = useMutation({
    mutationFn: () => jobsRepository.closeJob(jobId!),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['jobs'] });
      router.back();
    },
    onError: () => toast.error(t('errors.generic')),
  });

  const pickResume = async () => {
    const result = await DocumentPicker.getDocumentAsync({
      type: [
        'application/pdf',
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      ],
      copyToCacheDirectory: true,
    });
    if (result.canceled || !result.assets?.[0]) return;
    const asset = result.assets[0];
    setResume({ uri: asset.uri, name: asset.name, mimeType: asset.mimeType ?? 'application/pdf' });
  };

  if (detail.isPending) {
    return (
      <AuthScaffold title={t('jobs.title')}>
        <View style={{ gap: spacing.sm }}>
          <SkeletonRow />
          <SkeletonRow />
        </View>
      </AuthScaffold>
    );
  }

  if (detail.isError || !detail.data) {
    return (
      <AuthScaffold title={t('jobs.title')}>
        <Text variant="callout" color="textTertiary" align="center">
          {t('errors.generic')}
        </Text>
      </AuthScaffold>
    );
  }

  const { job, myApplicationStatus } = detail.data;
  const isMine = job.createdBy === myId;
  const canApply = status === 'signedIn' && !isMine && job.status === 'open';

  return (
    <AuthScaffold title={job.title} subtitle={`${job.companyName}${job.city ? ` · ${job.city}` : ''}`}>
      <View style={{ gap: spacing.md }}>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: spacing.xs }}>
          <Badge label={t(`jobs.types.${job.type}`)} />
          {salaryLabel(job) ? <Badge label={salaryLabel(job)!} tone="success" /> : null}
          <Text variant="caption" color="textTertiary">
            {timeAgo(job.createdAt)} · {t('jobs.applicants', { count: job.applicationsCount })}
          </Text>
        </View>

        <Text variant="body" color="textSecondary">
          {job.description}
        </Text>

        {isMine ? (
          <View style={{ gap: spacing.xs }}>
            <Button
              label={t('jobs.viewApplicants', { count: job.applicationsCount })}
              variant="secondary"
              fullWidth
              leftIcon={<Users size={18} color={colors.primaryText} strokeWidth={2} />}
              onPress={() =>
                router.push({ pathname: '/jobs/applicants/[jobId]', params: { jobId: job.id } })
              }
            />
            {job.status === 'open' ? (
              <Button
                label={t('jobs.closeJob')}
                variant="danger"
                fullWidth
                leftIcon={<XCircle size={18} color="#FFFFFF" strokeWidth={2} />}
                loading={close.isPending}
                onPress={() => close.mutate()}
              />
            ) : null}
          </View>
        ) : myApplicationStatus ? (
          <Card style={{ alignItems: 'center', gap: spacing.xxs }}>
            <Badge label={t(`jobs.statuses.${myApplicationStatus}`)} tone="success" />
            <Text variant="footnote" color="textSecondary">
              {t('jobs.alreadyApplied')}
            </Text>
          </Card>
        ) : job.applyUrl ? (
          <Button
            label={t('jobs.applyExternal')}
            variant="gradient"
            size="lg"
            fullWidth
            onPress={() => WebBrowser.openBrowserAsync(job.applyUrl!)}
          />
        ) : canApply ? (
          <Card style={{ gap: spacing.sm }}>
            <Text variant="subhead">{t('jobs.applyTitle')}</Text>
            <Button
              label={resume ? resume.name : t('jobs.pickResume')}
              variant="secondary"
              fullWidth
              leftIcon={<FileText size={18} color={colors.primaryText} strokeWidth={2} />}
              onPress={pickResume}
            />
            <TextInput
              value={coverNote}
              onChangeText={setCoverNote}
              placeholder={t('jobs.coverPlaceholder')}
              placeholderTextColor={colors.textTertiary}
              multiline
              maxLength={2000}
              style={{
                backgroundColor: colors.bgSunken,
                borderRadius: radius.sm,
                borderWidth: 1.5,
                borderColor: colors.borderSubtle,
                paddingHorizontal: spacing.md,
                paddingVertical: 12,
                minHeight: 90,
                textAlignVertical: 'top',
                color: colors.textPrimary,
                fontSize: 15,
                fontFamily: 'Inter_400Regular',
              }}
              accessibilityLabel={t('jobs.coverPlaceholder')}
            />
            <Button
              label={t('jobs.apply')}
              variant="gradient"
              size="lg"
              fullWidth
              disabled={!resume}
              loading={apply.isPending}
              onPress={() => apply.mutate()}
            />
          </Card>
        ) : (
          <Text variant="footnote" color="textTertiary" align="center">
            {status === 'guest' ? t('auth.guestGateBody') : t('jobs.closed')}
          </Text>
        )}
      </View>
    </AuthScaffold>
  );
}
