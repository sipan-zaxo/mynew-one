import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { ArrowLeft, ArrowRight, CalendarCheck, GraduationCap, Search, Star, UserPlus } from 'lucide-react-native';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { I18nManager, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useAuthStore } from '@/features/auth';
import { qk } from '@/lib/query/keys';
import { useDebouncedValue } from '@/shared/hooks/useDebouncedValue';
import { Avatar, Card, Chip, EmptyState, Input, PressableScale, SkeletonRow, Text } from '@/shared/components/ui';
import { toast } from '@/shared/store/ui.store';
import { minTouchTarget, moduleAccents, useTheme } from '@/theme';

import { tutorsRepository, type TutorMode } from '../api/tutors.repository';

export function rateLabel(rate: number, currency: string): string {
  const amount = rate.toLocaleString('en-US');
  return currency === 'USD' ? `$${amount}/h` : `${amount} IQD/h`;
}

export function TutorsScreen() {
  const { t } = useTranslation();
  const { colors, spacing, radius } = useTheme();
  const insets = useSafeAreaInsets();
  const status = useAuthStore((s) => s.status);
  const BackIcon = I18nManager.isRTL ? ArrowRight : ArrowLeft;

  const [query, setQuery] = useState('');
  const [mode, setMode] = useState<TutorMode | undefined>(undefined);
  const debouncedQuery = useDebouncedValue(query, 350);
  const filters = useMemo(() => ({ query: debouncedQuery || undefined, mode }), [debouncedQuery, mode]);

  const tutors = useQuery({
    queryKey: qk.tutoring.list(filters),
    queryFn: () => tutorsRepository.list(filters),
  });

  const requireFullUser = (): boolean => {
    if (status === 'guest') {
      toast.info(t('auth.guestGateBody'));
      return false;
    }
    return true;
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.bgCanvas }}>
      <View style={{ paddingTop: insets.top + spacing.md, paddingHorizontal: spacing.gutter, gap: spacing.sm }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
          {router.canGoBack() ? (
            <PressableScale
              onPress={() => router.back()}
              accessibilityLabel="Back"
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
              <BackIcon size={20} color={colors.textPrimary} strokeWidth={2} />
            </PressableScale>
          ) : null}
          <Text variant="title1" style={{ flex: 1 }}>
            {t('tutoring.title')}
          </Text>
          <PressableScale
            onPress={() => {
              if (requireFullUser()) router.push('/tutors/bookings');
            }}
            accessibilityLabel={t('tutoring.myBookings')}
            style={{
              width: 44,
              height: 44,
              borderRadius: radius.sm,
              backgroundColor: colors.bgSurface,
              borderWidth: 1,
              borderColor: colors.borderSubtle,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <CalendarCheck size={20} color={colors.textPrimary} strokeWidth={2} />
          </PressableScale>
          <PressableScale
            onPress={() => {
              if (requireFullUser()) router.push('/tutors/become');
            }}
            accessibilityLabel={t('tutoring.becomeTutor')}
            style={{
              width: 44,
              height: 44,
              borderRadius: radius.sm,
              backgroundColor: colors.primary,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <UserPlus size={20} color={colors.textInverse} strokeWidth={2} />
          </PressableScale>
        </View>

        <Input
          placeholder={t('tutoring.searchPlaceholder')}
          value={query}
          onChangeText={setQuery}
          leftIcon={<Search size={18} color={colors.textTertiary} />}
          autoCapitalize="none"
        />

        <View style={{ flexDirection: 'row', gap: spacing.xs }}>
          <Chip label={t('tutoring.all')} selected={!mode} onPress={() => setMode(undefined)} />
          <Chip label={t('tutoring.modes.online')} selected={mode === 'online'} onPress={() => setMode(mode === 'online' ? undefined : 'online')} />
          <Chip label={t('tutoring.modes.in_person')} selected={mode === 'in_person'} onPress={() => setMode(mode === 'in_person' ? undefined : 'in_person')} />
        </View>
      </View>

      <ScrollView
        contentContainerStyle={{ padding: spacing.gutter, paddingBottom: insets.bottom + 40, gap: spacing.xs }}
        showsVerticalScrollIndicator={false}
      >
        {tutors.isPending ? (
          <View style={{ gap: spacing.sm }}>
            <SkeletonRow />
            <SkeletonRow />
          </View>
        ) : (tutors.data ?? []).length === 0 ? (
          <View style={{ height: 320 }}>
            <EmptyState
              art={<GraduationCap size={40} color={moduleAccents.tutoring} strokeWidth={1.5} />}
              title={t('tutoring.emptyTitle')}
              body={t('tutoring.emptyBody')}
              actionLabel={status === 'guest' ? undefined : t('tutoring.becomeTutor')}
              onAction={status === 'guest' ? undefined : () => router.push('/tutors/become')}
            />
          </View>
        ) : (
          tutors.data!.map((tutor) => (
            <Card
              key={tutor.userId}
              onPress={() => router.push({ pathname: '/tutors/[tutorId]', params: { tutorId: tutor.userId } })}
              style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}
            >
              <Avatar uri={tutor.avatarUrl} name={tutor.name || tutor.username} size={48} />
              <View style={{ flex: 1 }}>
                <Text variant="subhead" numberOfLines={1}>
                  {tutor.name || tutor.username}
                </Text>
                <Text variant="footnote" color="textSecondary" numberOfLines={1}>
                  {tutor.headline}
                </Text>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                  <Star size={12} color={colors.warning} fill={colors.warning} />
                  <Text variant="caption" color="textTertiary" tabular>
                    {tutor.avgRating > 0 ? tutor.avgRating.toFixed(1) : t('tutoring.noRating')} ·{' '}
                    {t(`tutoring.modes.${tutor.mode}`)}
                    {tutor.city ? ` · ${tutor.city}` : ''}
                  </Text>
                </View>
              </View>
              <Text variant="footnote" color="primaryText" tabular>
                {rateLabel(tutor.hourlyRate, tutor.currency)}
              </Text>
            </Card>
          ))
        )}
      </ScrollView>
    </View>
  );
}
