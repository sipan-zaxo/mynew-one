import { useMutation, useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { Search, UserPlus } from 'lucide-react-native';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { AuthScaffold } from '@/features/auth/components/AuthScaffold';
import { AppError } from '@/lib/errors';
import { qk } from '@/lib/query/keys';
import { useDebouncedValue } from '@/shared/hooks/useDebouncedValue';
import { Avatar, Card, EmptyState, Input, SkeletonRow, Text } from '@/shared/components/ui';
import { toast } from '@/shared/store/ui.store';
import { moduleAccents, useTheme } from '@/theme';

import { dmRepository } from '../api/dm.repository';

export function NewDmScreen() {
  const { t } = useTranslation();
  const { colors, spacing } = useTheme();
  const [query, setQuery] = useState('');
  const debouncedQuery = useDebouncedValue(query, 300);

  const results = useQuery({
    queryKey: qk.chats.userSearch(debouncedQuery),
    queryFn: () => dmRepository.searchUsers(debouncedQuery),
    enabled: debouncedQuery.trim().length >= 2,
  });

  const start = useMutation({
    mutationFn: (otherUserId: string) => dmRepository.startDm(otherUserId),
    onSuccess: (conversationId) =>
      router.replace({ pathname: '/dm/[conversationId]', params: { conversationId } }),
    onError: (error) =>
      toast.error(t(error instanceof AppError ? error.messageKey : 'errors.generic')),
  });

  return (
    <AuthScaffold title={t('chats.newDm')} subtitle={t('chats.newDmSubtitle')}>
      <View style={{ gap: spacing.md }}>
        <Input
          placeholder={t('chats.searchUsers')}
          value={query}
          onChangeText={setQuery}
          leftIcon={<Search size={18} color={colors.textTertiary} />}
          autoCapitalize="none"
          autoFocus
        />

        {results.isFetching ? (
          <View style={{ gap: spacing.sm }}>
            <SkeletonRow />
            <SkeletonRow />
          </View>
        ) : debouncedQuery.trim().length >= 2 && (results.data ?? []).length === 0 ? (
          <View style={{ height: 220 }}>
            <EmptyState
              art={<UserPlus size={36} color={moduleAccents.groups} strokeWidth={1.5} />}
              title={t('chats.noUsersFound')}
            />
          </View>
        ) : (
          <View style={{ gap: spacing.xs }}>
            {(results.data ?? []).map((user) => (
              <Card
                key={user.id}
                onPress={() => {
                  if (!start.isPending) start.mutate(user.id);
                }}
                style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}
              >
                <Avatar uri={user.avatarUrl} name={user.fullName || user.username} size={40} />
                <View style={{ flex: 1 }}>
                  <Text variant="subhead" numberOfLines={1}>
                    {user.fullName || user.username}
                  </Text>
                  <Text variant="caption" color="textTertiary" numberOfLines={1}>
                    @{user.username}
                  </Text>
                </View>
              </Card>
            ))}
          </View>
        )}
      </View>
    </AuthScaffold>
  );
}
