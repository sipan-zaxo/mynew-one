import type { LucideIcon } from 'lucide-react-native';
import { View } from 'react-native';

import { Screen } from '@/shared/components/layout/Screen';
import { Badge, Text } from '@/shared/components/ui';
import { useTheme } from '@/theme';

export interface PlaceholderScreenProps {
  title: string;
  icon: LucideIcon;
  accent: string;
  phase: string;
}

/** Stands in for unbuilt module screens so navigation is real from day one. */
export function PlaceholderScreen({ title, icon: Icon, accent, phase }: PlaceholderScreenProps) {
  const { spacing, radius } = useTheme();

  return (
    <Screen scroll={false} style={{ alignItems: 'center', justifyContent: 'center' }}>
      <View style={{ alignItems: 'center', gap: spacing.sm }}>
        <View
          style={{
            width: 72,
            height: 72,
            borderRadius: radius.lg,
            backgroundColor: `${accent}1F`,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Icon size={32} color={accent} strokeWidth={1.75} />
        </View>
        <Text variant="title2">{title}</Text>
        <Badge label={phase} tone="neutral" />
      </View>
    </Screen>
  );
}
