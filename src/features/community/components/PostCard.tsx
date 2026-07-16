import { Image } from 'expo-image';
import { ArrowBigDown, ArrowBigUp, BarChart3, CheckCircle2, MessageCircle } from 'lucide-react-native';
import { memo } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { pickLocalized } from '@/lib/i18n';
import { Badge, Card, PressableScale, Text } from '@/shared/components/ui';
import { timeAgo } from '@/shared/lib/time';
import { useTheme } from '@/theme';

import type { Post } from '../types/community.types';

export const PostCard = memo(function PostCard({
  post,
  onPress,
  onVote,
}: {
  post: Post;
  onPress: () => void;
  onVote: (value: -1 | 0 | 1) => void;
}) {
  const { t } = useTranslation();
  const { colors, spacing, radius } = useTheme();
  const score = post.upvotes - post.downvotes;

  return (
    <Card onPress={onPress} style={{ gap: spacing.xs }}>
      {/* Community · time */}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
        <Text variant="caption" color="textSecondary">
          {post.communityIcon ? `${post.communityIcon} ` : ''}
          {pickLocalized(post.communityName)}
        </Text>
        <Text variant="caption" color="textTertiary">
          · {post.author.fullName || post.author.username} · {timeAgo(post.createdAt)}
        </Text>
        {post.type === 'question' ? (
          post.isAnswered ? (
            <Badge label={t('community.answered')} tone="success" />
          ) : (
            <Badge label={t('community.question')} />
          )
        ) : null}
        {post.type === 'poll' ? <Badge label={t('community.poll')} tone="neutral" /> : null}
      </View>

      <Text variant="subhead">{post.title}</Text>

      {post.body ? (
        <Text variant="footnote" color="textSecondary" numberOfLines={3}>
          {post.body}
        </Text>
      ) : null}

      {post.imageUrls.length > 0 ? (
        <Image
          source={{ uri: post.imageUrls[0] }}
          style={{ width: '100%', height: 170, borderRadius: radius.sm }}
          contentFit="cover"
          transition={150}
          accessibilityIgnoresInvertColors
        />
      ) : null}

      {post.type === 'poll' && post.poll ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <BarChart3 size={14} color={colors.textTertiary} strokeWidth={2} />
          <Text variant="caption" color="textTertiary">
            {t('community.pollMeta', {
              options: post.poll.options.length,
              votes: post.poll.totalVotes,
            })}
          </Text>
        </View>
      ) : null}

      {/* Votes + comments */}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            backgroundColor: colors.bgSunken,
            borderRadius: radius.full,
            paddingHorizontal: 6,
            paddingVertical: 2,
            gap: 2,
          }}
        >
          <PressableScale
            onPress={() => onVote(post.myVote === 1 ? 0 : 1)}
            accessibilityLabel={t('community.upvote')}
            hitSlop={8}
          >
            <ArrowBigUp
              size={20}
              color={post.myVote === 1 ? colors.primary : colors.textTertiary}
              fill={post.myVote === 1 ? colors.primary : 'transparent'}
              strokeWidth={1.75}
            />
          </PressableScale>
          <Text
            variant="footnote"
            tabular
            color={post.myVote !== 0 ? 'primaryText' : 'textSecondary'}
            style={{ minWidth: 20, textAlign: 'center' }}
          >
            {score}
          </Text>
          <PressableScale
            onPress={() => onVote(post.myVote === -1 ? 0 : -1)}
            accessibilityLabel={t('community.downvote')}
            hitSlop={8}
          >
            <ArrowBigDown
              size={20}
              color={post.myVote === -1 ? colors.danger : colors.textTertiary}
              fill={post.myVote === -1 ? colors.danger : 'transparent'}
              strokeWidth={1.75}
            />
          </PressableScale>
        </View>

        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
          <MessageCircle size={15} color={colors.textTertiary} strokeWidth={2} />
          <Text variant="footnote" color="textTertiary" tabular>
            {post.commentsCount}
          </Text>
        </View>

        {post.type === 'question' && post.isAnswered ? (
          <CheckCircle2 size={15} color={colors.success} strokeWidth={2} />
        ) : null}
      </View>
    </Card>
  );
});
