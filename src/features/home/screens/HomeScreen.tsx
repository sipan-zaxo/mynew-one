import { useQuery } from '@tanstack/react-query';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import {
  Bell,
  Bot,
  Briefcase,
  Calculator,
  CalendarDays,
  Flame,
  GraduationCap,
  Library,
  ShoppingBag,
  Timer,
  type LucideIcon,
} from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
import { ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useAuthStore } from '@/features/auth';
import { resourceRepository, ResourceCard } from '@/features/library';
import { notificationsRepository } from '@/features/notifications';
import { qk } from '@/lib/query/keys';
import { Screen } from '@/shared/components/layout/Screen';
import { Card, PressableScale, Text } from '@/shared/components/ui';
import { toast } from '@/shared/store/ui.store';
import { brandGradient, moduleAccents, useTheme } from '@/theme';

function greetingKey(): string {
  const h = new Date().getHours();
  if (h < 12) return 'home.greetingMorning';
  if (h < 17) return 'home.greetingAfternoon';
  return 'home.greetingEvening';
}

interface QuickAction {
  icon: LucideIcon;
  labelKey: string;
  accent: string;
  route?: string;
}

const QUICK_ACTIONS: QuickAction[] = [
  { icon: Bot, labelKey: 'home.actions.ai', accent: moduleAccents.ai, route: '/ai' },
  { icon: Library, labelKey: 'tabs.library', accent: moduleAccents.library, route: '/library' },
  {
    icon: ShoppingBag,
    labelKey: 'home.actions.marketplace',
    accent: moduleAccents.marketplace,
    route: '/marketplace',
  },
  { icon: Briefcase, labelKey: 'home.actions.jobs', accent: moduleAccents.jobs, route: '/jobs' },
  { icon: CalendarDays, labelKey: 'home.actions.events', accent: moduleAccents.events, route: '/events' },
  { icon: GraduationCap, labelKey: 'home.actions.tutoring', accent: moduleAccents.tutoring, route: '/tutors' },
  { icon: Calculator, labelKey: 'home.actions.gpa', accent: moduleAccents.focus },
  { icon: Timer, labelKey: 'home.actions.focus', accent: moduleAccents.focus },
];

export function HomeScreen() {
  const { t } = useTranslation();
  const { colors, spacing, radius } = useTheme();
  const insets = useSafeAreaInsets();
  const profile = useAuthStore((s) => s.profile);
  const status = useAuthStore((s) => s.status);

  const firstName = profile?.fullName.split(/\s+/)[0] ?? t('home.studentFallback');

  const unread = useQuery({
    queryKey: qk.notifications.unread,
    queryFn: notificationsRepository.unreadCount,
    enabled: status === 'signedIn',
    refetchInterval: 60_000,
  });

  const recent = useQuery({
    queryKey: qk.library.recent(profile?.departmentId ?? null),
    queryFn: () => resourceRepository.recentForDepartment(profile?.departmentId ?? null, 6),
    staleTime: 2 * 60 * 1000,
  });

  return (
    <Screen padded={false}>
      <View style={{ paddingTop: insets.top + spacing.md, gap: spacing.section }}>
        {/* Greeting + notifications bell */}
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'flex-start',
            paddingHorizontal: spacing.gutter,
            gap: spacing.sm,
          }}
        >
          <View style={{ flex: 1, gap: spacing.xxs }}>
            <Text variant="title1">{t(greetingKey(), { name: firstName })}</Text>
            <Text variant="callout" color="textSecondary">
              {t('common.tagline')}
            </Text>
          </View>
          {status === 'signedIn' ? (
            <PressableScale
              onPress={() => router.push('/notifications')}
              accessibilityLabel={t('notifications.title')}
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
              <Bell size={20} color={colors.textPrimary} strokeWidth={2} />
              {(unread.data ?? 0) > 0 ? (
                <View
                  style={{
                    position: 'absolute',
                    top: 8,
                    right: 8,
                    minWidth: 16,
                    height: 16,
                    borderRadius: 8,
                    backgroundColor: colors.danger,
                    alignItems: 'center',
                    justifyContent: 'center',
                    paddingHorizontal: 3,
                  }}
                >
                  <Text variant="caption" color="textInverse" style={{ fontSize: 10, lineHeight: 12 }}>
                    {Math.min(unread.data ?? 0, 99)}
                  </Text>
                </View>
              ) : null}
            </PressableScale>
          ) : null}
        </View>

        {/* Streak hero */}
        <View style={{ paddingHorizontal: spacing.gutter }}>
          <PressableScale style={{ borderRadius: radius.xl, overflow: 'hidden' }}>
            <LinearGradient
              colors={[...brandGradient]}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={{ padding: spacing.gutter, gap: spacing.xs }}
            >
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs }}>
                <Flame size={28} color="#FFD9A0" fill="#FFB454" />
                <Text variant="title2" color="textInverse">
                  {t('home.dayStreak', { count: profile?.streakCurrent ?? 0 })}
                </Text>
              </View>
              <Text variant="callout" color="textInverse" style={{ opacity: 0.85 }}>
                {t('home.continueStudying')}
              </Text>
            </LinearGradient>
          </PressableScale>
        </View>

        {/* Quick actions */}
        <View
          style={{
            flexDirection: 'row',
            flexWrap: 'wrap',
            gap: spacing.sm,
            paddingHorizontal: spacing.gutter,
          }}
        >
          {QUICK_ACTIONS.map(({ icon: Icon, labelKey, accent, route }) => (
            <Card
              key={labelKey}
              onPress={() =>
                route ? router.push(route as never) : toast.info(t('common.comingSoon'))
              }
              style={{ width: '30%', alignItems: 'center', gap: spacing.xs }}
            >
              <View
                style={{
                  width: 44,
                  height: 44,
                  borderRadius: radius.sm,
                  backgroundColor: `${accent}1F`,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Icon size={22} color={accent} strokeWidth={1.75} />
              </View>
              <Text variant="caption" color="textSecondary" numberOfLines={1}>
                {t(labelKey)}
              </Text>
            </Card>
          ))}
        </View>

        {/* Dev: design-system gallery entry (removed before release) */}
        {__DEV__ ? (
          <View style={{ paddingHorizontal: spacing.gutter }}>
            <Card onPress={() => router.push('/gallery')} variant="outlined">
              <Text variant="subhead" color="textTertiary">
                Design System Gallery (dev)
              </Text>
            </Card>
          </View>
        ) : null}

        {/* Recent notes from department */}
        {recent.data && recent.data.length > 0 ? (
          <View style={{ gap: spacing.sm }}>
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                paddingHorizontal: spacing.gutter,
              }}
            >
              <Text variant="title3" style={{ flex: 1 }}>
                {t('home.recentNotes')}
              </Text>
              <PressableScale onPress={() => router.push('/library' as never)} hitSlop={8}>
                <Text variant="subhead" color="primaryText">
                  {t('common.seeAll')}
                </Text>
              </PressableScale>
            </View>
            <ScrollView horizontal showsHorizontalScrollIndicator={false}>
              <View
                style={{
                  flexDirection: 'row',
                  gap: spacing.sm,
                  paddingHorizontal: spacing.gutter,
                }}
              >
                {recent.data.map((resource) => (
                  <View key={resource.id} style={{ width: 300 }}>
                    <ResourceCard resource={resource} />
                  </View>
                ))}
              </View>
            </ScrollView>
          </View>
        ) : null}
      </View>
    </Screen>
  );
}
