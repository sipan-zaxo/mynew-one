import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import {
  Bot,
  Briefcase,
  Calculator,
  CalendarDays,
  Flame,
  Palette,
  ShoppingBag,
  Timer,
} from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Screen } from '@/shared/components/layout/Screen';
import { Card, PressableScale, Text } from '@/shared/components/ui';
import { brandGradient, moduleAccents, useTheme } from '@/theme';

function greetingKey(): string {
  const h = new Date().getHours();
  if (h < 12) return 'home.greetingMorning';
  if (h < 17) return 'home.greetingAfternoon';
  return 'home.greetingEvening';
}

const QUICK_ACTIONS = [
  { icon: Bot, labelKey: 'AI Assistant', accent: moduleAccents.ai },
  { icon: ShoppingBag, labelKey: 'Marketplace', accent: moduleAccents.marketplace },
  { icon: Briefcase, labelKey: 'Jobs', accent: moduleAccents.jobs },
  { icon: CalendarDays, labelKey: 'Events', accent: moduleAccents.events },
  { icon: Calculator, labelKey: 'GPA', accent: moduleAccents.tutoring },
  { icon: Timer, labelKey: 'Focus', accent: moduleAccents.focus },
] as const;

export default function HomeScreen() {
  const { t } = useTranslation();
  const { colors, spacing, radius } = useTheme();
  const insets = useSafeAreaInsets();

  return (
    <Screen>
      <View style={{ paddingTop: insets.top + spacing.md, gap: spacing.section }}>
        {/* Greeting */}
        <View style={{ gap: spacing.xxs }}>
          <Text variant="title1">{t(greetingKey(), { name: 'Student' })}</Text>
          <Text variant="callout" color="textSecondary">
            {t('common.tagline')}
          </Text>
        </View>

        {/* Streak hero card */}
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
                {t('home.dayStreak', { count: 0 })}
              </Text>
            </View>
            <Text variant="callout" color="textInverse" style={{ opacity: 0.85 }}>
              {t('home.continueStudying')}
            </Text>
          </LinearGradient>
        </PressableScale>

        {/* Quick actions */}
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
          {QUICK_ACTIONS.map(({ icon: Icon, labelKey, accent }) => (
            <Card
              key={labelKey}
              onPress={() => {}}
              style={{ width: '30.5%', alignItems: 'center', gap: spacing.xs }}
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
                {labelKey}
              </Text>
            </Card>
          ))}
        </View>

        {/* Dev: design-system gallery entry (removed before release) */}
        <Card onPress={() => router.push('/gallery')} variant="outlined">
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
            <Palette size={20} color={colors.primary} strokeWidth={1.75} />
            <View style={{ flex: 1 }}>
              <Text variant="headline">Design System Gallery</Text>
              <Text variant="footnote" color="textTertiary">
                Dev-only — components, themes, RTL
              </Text>
            </View>
          </View>
        </Card>
      </View>
    </Screen>
  );
}
