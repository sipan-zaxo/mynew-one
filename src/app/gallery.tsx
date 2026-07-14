import { Flame, Search, Star } from 'lucide-react-native';
import { useState } from 'react';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Screen } from '@/shared/components/layout/Screen';
import {
  Avatar,
  Badge,
  Button,
  Card,
  Chip,
  EmptyState,
  Input,
  Skeleton,
  SkeletonRow,
  Text,
} from '@/shared/components/ui';
import { useTheme, useThemeStore, type ThemePreference } from '@/theme';

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  const { spacing } = useTheme();
  return (
    <View style={{ gap: spacing.sm }}>
      <Text variant="title3">{title}</Text>
      {children}
    </View>
  );
}

/** Dev-only living style guide: every primitive, every variant, both themes. */
export default function GalleryScreen() {
  const { spacing, colors } = useTheme();
  const insets = useSafeAreaInsets();
  const preference = useThemeStore((s) => s.preference);
  const setPreference = useThemeStore((s) => s.setPreference);
  const [inputValue, setInputValue] = useState('');
  const [chipOn, setChipOn] = useState(true);

  return (
    <Screen>
      <View style={{ paddingTop: insets.top + spacing.md, gap: spacing.section }}>
        <Text variant="title1">Design System</Text>

        <Section title="Theme">
          <View style={{ flexDirection: 'row', gap: spacing.xs }}>
            {(['system', 'light', 'dark'] as ThemePreference[]).map((p) => (
              <Chip
                key={p}
                label={p}
                selected={preference === p}
                onPress={() => setPreference(p)}
              />
            ))}
          </View>
        </Section>

        <Section title="Typography">
          <Text variant="display">Display</Text>
          <Text variant="title1">Title 1</Text>
          <Text variant="title2">Title 2</Text>
          <Text variant="headline">Headline</Text>
          <Text variant="body">Body — the quick brown fox jumps over the lazy dog.</Text>
          <Text variant="subhead" color="textSecondary">
            Subhead secondary
          </Text>
          <Text variant="footnote" color="textTertiary">
            Footnote tertiary
          </Text>
        </Section>

        <Section title="Buttons">
          <View style={{ gap: spacing.xs }}>
            <Button label="Primary" onPress={() => {}} />
            <Button label="Gradient" variant="gradient" onPress={() => {}} />
            <Button label="Secondary" variant="secondary" onPress={() => {}} />
            <Button label="Ghost" variant="ghost" onPress={() => {}} />
            <Button label="Danger" variant="danger" onPress={() => {}} />
            <Button label="Loading" loading onPress={() => {}} />
            <View style={{ flexDirection: 'row', gap: spacing.xs }}>
              <Button label="Small" size="sm" onPress={() => {}} />
              <Button label="Large" size="lg" onPress={() => {}} />
            </View>
          </View>
        </Section>

        <Section title="Inputs">
          <Input
            label="Email"
            placeholder="you@university.edu"
            value={inputValue}
            onChangeText={setInputValue}
            leftIcon={<Search size={18} color={colors.textTertiary} />}
            hint="We'll send a verification code"
          />
          <Input label="With error" placeholder="Type here" error="This field is required" />
        </Section>

        <Section title="Cards">
          <Card>
            <Text variant="headline">Elevated card</Text>
            <Text variant="callout" color="textSecondary">
              Soft shadow on light, border on dark.
            </Text>
          </Card>
          <Card variant="outlined">
            <Text variant="headline">Outlined card</Text>
          </Card>
        </Section>

        <Section title="Chips & Badges">
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs }}>
            <Chip label="Selectable" selected={chipOn} onPress={() => setChipOn((v) => !v)} />
            <Chip label="Idle" onPress={() => {}} />
            <Chip
              label="With icon"
              leftIcon={<Flame size={14} color={colors.streak} />}
              onPress={() => {}}
            />
          </View>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs }}>
            <Badge label="Primary" />
            <Badge label="Success" tone="success" />
            <Badge label="Warning" tone="warning" />
            <Badge label="Danger" tone="danger" />
            <Badge label="Neutral" tone="neutral" />
          </View>
        </Section>

        <Section title="Avatars">
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
            <Avatar name="Lana Ahmed" size={32} />
            <Avatar name="Aram Karim" size={48} />
            <Avatar name="Zhilan Omar" size={64} showRing />
          </View>
        </Section>

        <Section title="Skeletons">
          <SkeletonRow />
          <Skeleton height={80} />
        </Section>

        <Section title="Empty state">
          <View style={{ height: 220 }}>
            <EmptyState
              art={<Star size={40} color={colors.primary} strokeWidth={1.5} />}
              title="Nothing here yet"
              body="This is how every module renders its empty state."
              actionLabel="Do something"
              onAction={() => {}}
            />
          </View>
        </Section>
      </View>
    </Screen>
  );
}
