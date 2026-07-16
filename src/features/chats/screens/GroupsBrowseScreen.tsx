import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { KeyRound, Search, Users } from 'lucide-react-native';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { AuthScaffold } from '@/features/auth/components/AuthScaffold';
import { AppError } from '@/lib/errors';
import { qk } from '@/lib/query/keys';
import { useDebouncedValue } from '@/shared/hooks/useDebouncedValue';
import { Button, Card, EmptyState, Input, SkeletonRow, Text } from '@/shared/components/ui';
import { toast } from '@/shared/store/ui.store';
import { moduleAccents, useTheme } from '@/theme';

import { groupsRepository } from '../api/groups.repository';

export function GroupsBrowseScreen() {
  const { t } = useTranslation();
  const { colors, spacing, radius } = useTheme();
  const queryClient = useQueryClient();

  const [query, setQuery] = useState('');
  const [inviteCode, setInviteCode] = useState('');
  const debouncedQuery = useDebouncedValue(query, 300);

  const groups = useQuery({
    queryKey: qk.chats.groupsDiscover(debouncedQuery),
    queryFn: () => groupsRepository.discover(debouncedQuery),
  });

  const openGroup = (groupId: string) => {
    queryClient.invalidateQueries({ queryKey: qk.chats.myGroups });
    router.replace({ pathname: '/groups/[groupId]', params: { groupId } });
  };

  const join = useMutation({
    mutationFn: (groupId: string) => groupsRepository.joinPublic(groupId).then(() => groupId),
    onSuccess: openGroup,
    onError: (error) =>
      toast.error(t(error instanceof AppError ? error.messageKey : 'errors.generic')),
  });

  const joinByCode = useMutation({
    mutationFn: () => groupsRepository.joinByCode(inviteCode),
    onSuccess: openGroup,
    onError: (error) =>
      toast.error(t(error instanceof AppError ? error.messageKey : 'errors.generic')),
  });

  return (
    <AuthScaffold title={t('chats.browseGroups')} subtitle={t('chats.browseGroupsSubtitle')}>
      <View style={{ gap: spacing.md }}>
        {/* Join by invite code */}
        <Card style={{ gap: spacing.xs }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <KeyRound size={16} color={colors.textSecondary} strokeWidth={2} />
            <Text variant="subhead">{t('chats.haveInvite')}</Text>
          </View>
          <View style={{ flexDirection: 'row', gap: spacing.xs, alignItems: 'center' }}>
            <View style={{ flex: 1 }}>
              <Input
                placeholder={t('chats.inviteCodePlaceholder')}
                value={inviteCode}
                onChangeText={setInviteCode}
                autoCapitalize="none"
              />
            </View>
            <Button
              label={t('chats.join')}
              size="md"
              disabled={inviteCode.trim().length < 6}
              loading={joinByCode.isPending}
              onPress={() => joinByCode.mutate()}
            />
          </View>
        </Card>

        <Input
          placeholder={t('chats.searchGroups')}
          value={query}
          onChangeText={setQuery}
          leftIcon={<Search size={18} color={colors.textTertiary} />}
          autoCapitalize="none"
        />

        {groups.isPending ? (
          <View style={{ gap: spacing.sm }}>
            <SkeletonRow />
            <SkeletonRow />
          </View>
        ) : (groups.data ?? []).length === 0 ? (
          <View style={{ height: 220 }}>
            <EmptyState
              art={<Users size={36} color={moduleAccents.groups} strokeWidth={1.5} />}
              title={t('chats.noGroupsFound')}
              body={t('chats.noGroupsFoundBody')}
              actionLabel={t('chats.createGroup')}
              onAction={() => router.push('/groups/create')}
            />
          </View>
        ) : (
          <View style={{ gap: spacing.xs }}>
            {groups.data!.map((group) => (
              <Card key={group.id} style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
                <View
                  style={{
                    width: 44,
                    height: 44,
                    borderRadius: radius.sm,
                    backgroundColor: `${moduleAccents.groups}1F`,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <Users size={20} color={moduleAccents.groups} strokeWidth={1.75} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text variant="subhead" numberOfLines={1}>
                    {group.name}
                  </Text>
                  {group.description ? (
                    <Text variant="caption" color="textTertiary" numberOfLines={1}>
                      {group.description}
                    </Text>
                  ) : null}
                  <Text variant="caption" color="textTertiary" tabular>
                    {t('chats.memberCount', { count: group.membersCount })}
                  </Text>
                </View>
                <Button
                  label={t('chats.join')}
                  size="sm"
                  loading={join.isPending && join.variables === group.id}
                  onPress={() => join.mutate(group.id)}
                />
              </Card>
            ))}
          </View>
        )}
      </View>
    </AuthScaffold>
  );
}
