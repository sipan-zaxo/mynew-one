import { router } from 'expo-router';
import {
  BookOpen,
  Download,
  FileQuestion,
  FileText,
  FlaskConical,
  Heart,
  Microscope,
  Presentation,
  Star,
  type LucideIcon,
} from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { Card, Text } from '@/shared/components/ui';
import { moduleAccents, useTheme } from '@/theme';

import type { Resource, ResourceType } from '../types/library.types';

export const TYPE_META: Record<ResourceType, { icon: LucideIcon; accent: string }> = {
  book: { icon: BookOpen, accent: moduleAccents.library },
  slides: { icon: Presentation, accent: moduleAccents.events },
  research: { icon: Microscope, accent: moduleAccents.tutoring },
  lab_manual: { icon: FlaskConical, accent: moduleAccents.groups },
  note: { icon: FileText, accent: moduleAccents.ai },
  past_exam: { icon: FileQuestion, accent: moduleAccents.community },
};

function Meta({ icon: Icon, value }: { icon: LucideIcon; value: string | number }) {
  const { colors } = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3 }}>
      <Icon size={13} color={colors.textTertiary} strokeWidth={1.75} />
      <Text variant="caption" color="textTertiary" tabular>
        {String(value)}
      </Text>
    </View>
  );
}

export function ResourceCard({ resource }: { resource: Resource }) {
  const { t } = useTranslation();
  const { spacing, radius } = useTheme();
  const { icon: TypeIcon, accent } = TYPE_META[resource.type];

  return (
    <Card
      onPress={() => router.push({ pathname: '/library/[resourceId]', params: { resourceId: resource.id } })}
      style={{ flexDirection: 'row', gap: spacing.sm }}
    >
      <View
        style={{
          width: 48,
          height: 48,
          borderRadius: radius.sm,
          backgroundColor: `${accent}1F`,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <TypeIcon size={24} color={accent} strokeWidth={1.75} />
      </View>
      <View style={{ flex: 1, gap: 4 }}>
        <Text variant="headline" numberOfLines={2}>
          {resource.title}
        </Text>
        <Text variant="footnote" color="textTertiary" numberOfLines={1}>
          {t(`library.types.${resource.type}`)}
          {resource.year ? ` · ${resource.year}` : ''}
          {resource.stage ? ` · ${t('onboarding.stageN', { n: resource.stage })}` : ''}
          {' · '}
          {resource.uploaderName}
        </Text>
        <View style={{ flexDirection: 'row', gap: spacing.sm, marginTop: 2 }}>
          {resource.ratingsCount > 0 ? <Meta icon={Star} value={resource.avgRating.toFixed(1)} /> : null}
          <Meta icon={Download} value={resource.downloadsCount} />
          <Meta icon={Heart} value={resource.likesCount} />
          <Text variant="caption" color="textTertiary" style={{ marginStart: 'auto' as never }}>
            {(resource.fileSize / 1048576).toFixed(1)} MB · {resource.fileType.toUpperCase()}
          </Text>
        </View>
      </View>
    </Card>
  );
}
