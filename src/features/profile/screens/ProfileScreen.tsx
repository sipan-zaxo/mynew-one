import { useQuery } from '@tanstack/react-query';
import { router, type Href } from 'expo-router';
import {
  Bookmark,
  ChevronLeft,
  ChevronRight,
  FileUp,
  Flame,
  Pencil,
  Settings,
  Star,
  Trophy,
  UserPlus,
  type LucideIcon,
} from 'lucide-react-native';
import { I18nManager } from 'react-native';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { authRepository, useAuthStore } from '@/features/auth';
import { academicRepository } from '@/features/onboarding';
import { qk } from '@/lib/query/keys';
import { Screen } from '@/shared/components/layout/Screen';
import { Avatar, Button, Card, EmptyState, PressableScale, Text } from '@/shared/components/ui';
import { minTouchTarget, useTheme } from '@/theme';

function StatTile({ icon, value, label }: { icon: React.ReactNode; value: string; label: string }) {
  const { spacing } = useTheme();
  return (
    <Card style={{ flex: 1, alignItems: 'center', gap: spacing.xxs }}>
      {icon}
      <Text variant="title3" tabular>
        {value}
      </Text>
      <Text variant="caption" color="textTertiary">
        {label}
      </Text>
    </Card>
  );
}

function MenuRow({ icon: Icon, label, href }: { icon: LucideIcon; label: string; href: Href }) {
  const { colors, spacing, radius } = useTheme();
  const Chevron = I18nManager.isRTL ? ChevronLeft : ChevronRight;
  return (
    <Card
      onPress={() => router.push(href)}
      style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}
    >
      <View
        style={{
          width: 36,
          height: 36,
          borderRadius: radius.xs,
          backgroundColor: colors.primaryTint,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Icon size={18} color={colors.primaryText} strokeWidth={1.75} />
      </View>
      <Text variant="headline" style={{ flex: 1 }}>
        {label}
      </Text>
      <Chevron size={18} color={colors.textTertiary} />
    </Card>
  );
}

export function ProfileScreen() {
  const { t } = useTranslation();
  const { colors, spacing, radius } = useTheme();
  const insets = useSafeAreaInsets();
  const status = useAuthStore((s) => s.status);
  const profile = useAuthStore((s) => s.profile);

  const universities = useQuery({
    queryKey: qk.academic.universities,
    queryFn: academicRepository.getUniversities,
    staleTime: 24 * 60 * 60 * 1000,
    enabled: !!profile?.universityId,
  });
  const universityName = universities.data?.find((u) => u.id === profile?.universityId)?.name;

  if (status === 'guest' || !profile) {
    return (
      <Screen scroll={false}>
        <EmptyState
          art={<UserPlus size={40} color={colors.primary} strokeWidth={1.5} />}
          title={t('auth.guestGateTitle')}
          body={t('auth.guestGateBody')}
          actionLabel={t('auth.register')}
          onAction={() => authRepository.signOut()}
        />
      </Screen>
    );
  }

  return (
    <Screen>
      <View style={{ paddingTop: insets.top + spacing.md, gap: spacing.lg }}>
        <View style={{ flexDirection: 'row', justifyContent: 'flex-end' }}>
          <PressableScale
            onPress={() => router.push('/settings')}
            accessibilityLabel={t('settings.title')}
            style={{
              width: minTouchTarget,
              height: minTouchTarget,
              borderRadius: radius.sm,
              backgroundColor: colors.bgSurface,
              borderWidth: 1,
              borderColor: colors.borderSubtle,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Settings size={20} color={colors.textPrimary} strokeWidth={1.75} />
          </PressableScale>
        </View>

        <View style={{ alignItems: 'center', gap: spacing.sm }}>
          <Avatar uri={profile.avatarUrl} name={profile.fullName} size={96} showRing />
          <View style={{ alignItems: 'center', gap: 2 }}>
            <Text variant="title2">{profile.fullName}</Text>
            <Text variant="callout" color="textTertiary">
              @{profile.username}
            </Text>
            {universityName ? (
              <Text variant="subhead" color="textSecondary">
                {universityName}
                {profile.stage ? ` · ${t('onboarding.stageN', { n: profile.stage })}` : ''}
              </Text>
            ) : null}
          </View>
          {profile.bio ? (
            <Text variant="callout" color="textSecondary" align="center">
              {profile.bio}
            </Text>
          ) : null}
          <Button
            label={t('profile.edit')}
            variant="secondary"
            size="sm"
            leftIcon={<Pencil size={14} color={colors.primaryText} />}
            onPress={() => router.push('/edit-profile')}
          />
        </View>

        <View style={{ flexDirection: 'row', gap: spacing.sm }}>
          <StatTile
            icon={<Star size={20} color={colors.xp} strokeWidth={1.75} />}
            value={String(profile.xp)}
            label="XP"
          />
          <StatTile
            icon={<Trophy size={20} color={colors.primary} strokeWidth={1.75} />}
            value={t('profile.levelN', { n: profile.level })}
            label={t('profile.level')}
          />
          <StatTile
            icon={<Flame size={20} color={colors.streak} strokeWidth={1.75} />}
            value={String(profile.streakCurrent)}
            label={t('profile.streak')}
          />
        </View>

        <View style={{ gap: spacing.xs }}>
          <MenuRow icon={Bookmark} label={t('profile.savedItems')} href="/saved" />
          <MenuRow icon={FileUp} label={t('profile.myUploads')} href="/my-uploads" />
        </View>
      </View>
    </Screen>
  );
}
