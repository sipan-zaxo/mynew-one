import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Users } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { useAuthStore } from '@/features/auth';
import { AuthScaffold } from '@/features/auth/components/AuthScaffold';
import { pickLocalized } from '@/lib/i18n';
import { qk } from '@/lib/query/keys';
import { Button, Card, EmptyState, SkeletonRow, Text } from '@/shared/components/ui';
import { toast } from '@/shared/store/ui.store';
import { moduleAccents, useTheme } from '@/theme';

import { communityRepository } from '../api/community.repository';
import type { Community } from '../types/community.types';

export function CommunitiesScreen() {
  const { t } = useTranslation();
  const { spacing, radius, colors } = useTheme();
  const status = useAuthStore((s) => s.status);
  const queryClient = useQueryClient();

  const communities = useQuery({
    queryKey: qk.community.communities,
    queryFn: communityRepository.listCommunities,
  });

  const toggle = useMutation({
    mutationFn: (community: Community) =>
      community.isJoined
        ? communityRepository.leave(community.id)
        : communityRepository.join(community.id),
    onSettled: () => queryClient.invalidateQueries({ queryKey: qk.community.communities }),
    onError: () => toast.error(t('errors.generic')),
  });

  const onToggle = (community: Community) => {
    if (status === 'guest') {
      toast.info(t('auth.guestGateBody'));
      return;
    }
    toggle.mutate(community);
  };

  return (
    <AuthScaffold title={t('community.browseTitle')} subtitle={t('community.browseSubtitle')}>
      {communities.isPending ? (
        <View style={{ gap: spacing.sm }}>
          <SkeletonRow />
          <SkeletonRow />
          <SkeletonRow />
        </View>
      ) : communities.isError ? (
        <View style={{ height: 240 }}>
          <EmptyState
            art={<Users size={40} color={moduleAccents.community} strokeWidth={1.5} />}
            title={t('errors.generic')}
            actionLabel={t('common.retry')}
            onAction={() => communities.refetch()}
          />
        </View>
      ) : (
        <View style={{ gap: spacing.xs }}>
          {communities.data.map((community) => (
            <Card key={community.id} style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
              <View
                style={{
                  width: 44,
                  height: 44,
                  borderRadius: radius.sm,
                  backgroundColor: colors.bgSunken,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Text variant="title3">{community.icon ?? '👥'}</Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text variant="subhead" numberOfLines={1}>
                  {pickLocalized(community.name)}
                </Text>
                <Text variant="caption" color="textTertiary" numberOfLines={2}>
                  {pickLocalized(community.description)}
                </Text>
                <Text variant="caption" color="textTertiary" tabular>
                  {t('community.memberCount', { count: community.membersCount })}
                </Text>
              </View>
              <Button
                label={community.isJoined ? t('community.joined') : t('community.join')}
                variant={community.isJoined ? 'secondary' : 'primary'}
                size="sm"
                onPress={() => onToggle(community)}
              />
            </Card>
          ))}
        </View>
      )}
    </AuthScaffold>
  );
}
