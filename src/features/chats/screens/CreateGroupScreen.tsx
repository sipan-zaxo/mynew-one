import { useMutation, useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { Lock } from 'lucide-react-native';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Switch, TextInput, View } from 'react-native';

import { AuthScaffold } from '@/features/auth/components/AuthScaffold';
import { AppError } from '@/lib/errors';
import { qk } from '@/lib/query/keys';
import { Button, Card, Text } from '@/shared/components/ui';
import { toast } from '@/shared/store/ui.store';
import { useTheme } from '@/theme';

import { groupsRepository } from '../api/groups.repository';

export function CreateGroupScreen() {
  const { t } = useTranslation();
  const { colors, spacing, radius } = useTheme();
  const queryClient = useQueryClient();

  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [isPrivate, setIsPrivate] = useState(false);

  const create = useMutation({
    mutationFn: () =>
      groupsRepository.createGroup({ name, description: description || undefined, isPrivate }),
    onSuccess: (groupId) => {
      queryClient.invalidateQueries({ queryKey: qk.chats.myGroups });
      router.replace({ pathname: '/groups/[groupId]', params: { groupId } });
    },
    onError: (error) =>
      toast.error(t(error instanceof AppError ? error.messageKey : 'errors.generic')),
  });

  const inputStyle = {
    backgroundColor: colors.bgSunken,
    borderRadius: radius.sm,
    borderWidth: 1.5,
    borderColor: colors.borderSubtle,
    paddingHorizontal: spacing.md,
    paddingVertical: 12,
    color: colors.textPrimary,
    fontSize: 15,
    fontFamily: 'Inter_400Regular',
  } as const;

  return (
    <AuthScaffold title={t('chats.createGroup')} subtitle={t('chats.createGroupSubtitle')}>
      <View style={{ gap: spacing.md }}>
        <TextInput
          value={name}
          onChangeText={setName}
          placeholder={t('chats.groupNamePlaceholder')}
          placeholderTextColor={colors.textTertiary}
          maxLength={80}
          style={inputStyle}
          accessibilityLabel={t('chats.groupNamePlaceholder')}
        />
        <TextInput
          value={description}
          onChangeText={setDescription}
          placeholder={t('chats.groupDescriptionPlaceholder')}
          placeholderTextColor={colors.textTertiary}
          multiline
          maxLength={500}
          style={[inputStyle, { minHeight: 90, textAlignVertical: 'top' }]}
          accessibilityLabel={t('chats.groupDescriptionPlaceholder')}
        />

        <Card style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
          <Lock size={18} color={colors.textSecondary} strokeWidth={2} />
          <View style={{ flex: 1 }}>
            <Text variant="subhead">{t('chats.privateGroup')}</Text>
            <Text variant="caption" color="textTertiary">
              {t('chats.privateGroupHint')}
            </Text>
          </View>
          <Switch
            value={isPrivate}
            onValueChange={setIsPrivate}
            trackColor={{ true: colors.primary, false: colors.borderSubtle }}
            accessibilityLabel={t('chats.privateGroup')}
          />
        </Card>

        <Button
          label={t('chats.createGroup')}
          variant="gradient"
          size="lg"
          fullWidth
          disabled={name.trim().length < 3}
          loading={create.isPending}
          onPress={() => create.mutate()}
        />
      </View>
    </AuthScaffold>
  );
}
