import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { ScrollView, View } from 'react-native';

import { qk } from '@/lib/query/keys';
import { Avatar, Text } from '@/shared/components/ui';
import { useTheme } from '@/theme';

import { resourceRepository } from '../api/resource.repository';

/** Horizontal top-contributors strip on the Library home. Hidden while empty. */
export function ContributorsRail() {
  const { t } = useTranslation();
  const { colors, spacing, radius } = useTheme();

  const contributors = useQuery({
    queryKey: qk.library.contributors,
    queryFn: () => resourceRepository.topContributors(10),
    staleTime: 5 * 60 * 1000,
  });

  if (!contributors.data || contributors.data.length === 0) return null;

  return (
    <View style={{ gap: spacing.xs }}>
      <Text variant="title3">{t('library.topContributors')}</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false}>
        <View style={{ flexDirection: 'row', gap: spacing.sm }}>
          {contributors.data.map((c) => (
            <View
              key={c.id}
              style={{
                alignItems: 'center',
                gap: 4,
                width: 76,
                paddingVertical: spacing.xs,
                borderRadius: radius.sm,
                backgroundColor: colors.bgSurface,
              }}
            >
              <Avatar uri={c.avatarUrl} name={c.fullName} size={48} showRing />
              <Text variant="caption" numberOfLines={1}>
                {c.fullName.split(' ')[0]}
              </Text>
              <Text variant="caption" color="textTertiary" tabular>
                {t('library.uploadsShort', { count: c.uploadsCount })}
              </Text>
            </View>
          ))}
        </View>
      </ScrollView>
    </View>
  );
}
