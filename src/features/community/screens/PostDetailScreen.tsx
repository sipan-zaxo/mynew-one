import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import {
  ArrowBigDown,
  ArrowBigUp,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Flag,
  Heart,
  Send,
  Trash2,
  X,
} from 'lucide-react-native';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  ActivityIndicator,
  Alert,
  I18nManager,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useAuthStore } from '@/features/auth';
import { AppError } from '@/lib/errors';
import { pickLocalized } from '@/lib/i18n';
import { qk } from '@/lib/query/keys';
import { Avatar, Badge, Card, PressableScale, SkeletonRow, Text } from '@/shared/components/ui';
import { toast } from '@/shared/store/ui.store';
import { timeAgo } from '@/shared/lib/time';
import { minTouchTarget, useTheme } from '@/theme';

import { communityRepository } from '../api/community.repository';
import type { Post, PostComment, ReportReason } from '../types/community.types';

export function PostDetailScreen() {
  const { t } = useTranslation();
  const { colors, spacing, radius } = useTheme();
  const insets = useSafeAreaInsets();
  const queryClient = useQueryClient();
  const status = useAuthStore((s) => s.status);
  const myId = useAuthStore((s) => s.profile?.id);
  const { postId } = useLocalSearchParams<{ postId: string }>();
  const BackIcon = I18nManager.isRTL ? ArrowRight : ArrowLeft;

  const [draft, setDraft] = useState('');
  const [replyTo, setReplyTo] = useState<PostComment | null>(null);

  const post = useQuery({
    queryKey: qk.community.post(postId ?? ''),
    queryFn: () => communityRepository.getPost(postId!),
    enabled: !!postId,
  });

  const comments = useQuery({
    queryKey: qk.community.comments(postId ?? ''),
    queryFn: () => communityRepository.getComments(postId!),
    enabled: !!postId,
  });

  const patchPost = (patch: (p: Post) => Post) =>
    queryClient.setQueryData(qk.community.post(postId ?? ''), (p: Post | undefined) =>
      p ? patch(p) : p,
    );

  const refreshFeeds = () =>
    queryClient.invalidateQueries({ queryKey: ['community', 'feed'] });

  const requireFullUser = (): boolean => {
    if (status === 'guest') {
      toast.info(t('auth.guestGateBody'));
      return false;
    }
    return true;
  };

  const vote = useMutation({
    mutationFn: (value: -1 | 0 | 1) => communityRepository.vote(postId!, value),
    onMutate: async (value) => {
      patchPost((p) => {
        const upvotes = p.upvotes - (p.myVote === 1 ? 1 : 0) + (value === 1 ? 1 : 0);
        const downvotes = p.downvotes - (p.myVote === -1 ? 1 : 0) + (value === -1 ? 1 : 0);
        return { ...p, myVote: value, upvotes, downvotes };
      });
    },
    onError: () => {
      toast.error(t('errors.generic'));
      queryClient.invalidateQueries({ queryKey: qk.community.post(postId ?? '') });
    },
    onSettled: refreshFeeds,
  });

  const votePoll = useMutation({
    mutationFn: (optionId: string) => communityRepository.votePoll(postId!, optionId),
    onMutate: async (optionId) => {
      patchPost((p) => {
        if (!p.poll) return p;
        const hadVote = p.poll.myOptionId !== null;
        return {
          ...p,
          poll: {
            ...p.poll,
            myOptionId: optionId,
            totalVotes: p.poll.totalVotes + (hadVote ? 0 : 1),
            options: p.poll.options.map((o) => ({
              ...o,
              votes:
                o.id === optionId
                  ? o.votes + 1
                  : o.id === p.poll!.myOptionId
                    ? Math.max(o.votes - 1, 0)
                    : o.votes,
            })),
          },
        };
      });
    },
    onError: () => {
      toast.error(t('errors.generic'));
      queryClient.invalidateQueries({ queryKey: qk.community.post(postId ?? '') });
    },
  });

  const addComment = useMutation({
    mutationFn: () => communityRepository.addComment(postId!, draft, replyTo?.id),
    onSuccess: () => {
      setDraft('');
      setReplyTo(null);
      queryClient.invalidateQueries({ queryKey: qk.community.comments(postId ?? '') });
      patchPost((p) => ({ ...p, commentsCount: p.commentsCount + 1 }));
      refreshFeeds();
    },
    onError: (error) =>
      toast.error(t(error instanceof AppError ? error.messageKey : 'errors.generic')),
  });

  const likeComment = useMutation({
    mutationFn: ({ comment, liked }: { comment: PostComment; liked: boolean }) =>
      communityRepository.setCommentLiked(comment.id, liked),
    onSettled: () =>
      queryClient.invalidateQueries({ queryKey: qk.community.comments(postId ?? '') }),
  });

  const accept = useMutation({
    mutationFn: ({ comment, isAccepted }: { comment: PostComment; isAccepted: boolean }) =>
      communityRepository.acceptAnswer(comment.id, isAccepted),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: qk.community.comments(postId ?? '') });
      queryClient.invalidateQueries({ queryKey: qk.community.post(postId ?? '') });
      refreshFeeds();
    },
    onError: () => toast.error(t('errors.generic')),
  });

  const removePost = useMutation({
    mutationFn: () => communityRepository.deletePost(postId!),
    onSuccess: () => {
      refreshFeeds();
      router.back();
    },
    onError: () => toast.error(t('errors.generic')),
  });

  const report = useMutation({
    mutationFn: (reason: ReportReason) => communityRepository.report('post', postId!, reason),
    onSuccess: () => toast.success(t('community.reported')),
    onError: () => toast.error(t('errors.generic')),
  });

  const onReport = () => {
    if (!requireFullUser()) return;
    Alert.alert(t('community.reportTitle'), undefined, [
      { text: t('community.reasons.spam'), onPress: () => report.mutate('spam') },
      {
        text: t('community.reasons.inappropriate'),
        onPress: () => report.mutate('inappropriate'),
      },
      { text: t('community.reasons.harassment'), onPress: () => report.mutate('harassment') },
      { text: t('common.cancel'), style: 'cancel' },
    ]);
  };

  const onDelete = () => {
    Alert.alert(t('community.deleteTitle'), t('community.deleteBody'), [
      { text: t('common.cancel'), style: 'cancel' },
      { text: t('community.delete'), style: 'destructive', onPress: () => removePost.mutate() },
    ]);
  };

  if (post.isPending) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.bgCanvas, padding: spacing.gutter, paddingTop: insets.top + spacing.md, gap: spacing.md }}>
        <SkeletonRow />
        <SkeletonRow />
      </View>
    );
  }

  if (post.isError || !post.data) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.bgCanvas, alignItems: 'center', justifyContent: 'center' }}>
        <Text variant="callout" color="textTertiary">
          {t('errors.generic')}
        </Text>
      </View>
    );
  }

  const data = post.data;
  const isMine = myId === data.author.id;
  const score = data.upvotes - data.downvotes;
  const showPollResults = !!data.poll && (data.poll.myOptionId !== null || data.poll.isEnded);

  const renderComment = (comment: PostComment, isReply = false) => (
    <View
      key={comment.id}
      style={{
        marginStart: isReply ? spacing.xl : 0,
        marginBottom: spacing.xs,
      }}
    >
      <Card
        variant="outlined"
        style={{
          gap: spacing.xxs,
          borderColor: comment.isAccepted ? colors.success : colors.borderSubtle,
          backgroundColor: comment.isAccepted ? 'rgba(16, 185, 129, 0.06)' : undefined,
        }}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs }}>
          <Avatar uri={comment.author.avatarUrl} name={comment.author.fullName} size={24} />
          <Text variant="caption" color="textSecondary" style={{ flex: 1 }} numberOfLines={1}>
            {comment.author.fullName || comment.author.username} · {timeAgo(comment.createdAt)}
          </Text>
          {comment.isAccepted ? <Badge label={t('community.acceptedAnswer')} tone="success" /> : null}
        </View>
        <Text variant="callout">{comment.body}</Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
          <PressableScale
            onPress={() => {
              if (!requireFullUser()) return;
              likeComment.mutate({ comment, liked: !comment.myLike });
            }}
            accessibilityLabel={t('community.like')}
            hitSlop={8}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}
          >
            <Heart
              size={14}
              color={comment.myLike ? colors.danger : colors.textTertiary}
              fill={comment.myLike ? colors.danger : 'transparent'}
              strokeWidth={2}
            />
            <Text variant="caption" color="textTertiary" tabular>
              {comment.likesCount}
            </Text>
          </PressableScale>
          {!isReply ? (
            <PressableScale
              onPress={() => {
                if (!requireFullUser()) return;
                setReplyTo(comment);
              }}
              accessibilityLabel={t('community.reply')}
              hitSlop={8}
            >
              <Text variant="caption" color="textSecondary">
                {t('community.reply')}
              </Text>
            </PressableScale>
          ) : null}
          {data.type === 'question' && isMine && !isReply ? (
            <PressableScale
              onPress={() => accept.mutate({ comment, isAccepted: !comment.isAccepted })}
              accessibilityLabel={t('community.markAnswer')}
              hitSlop={8}
              style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}
            >
              <CheckCircle2
                size={14}
                color={comment.isAccepted ? colors.success : colors.textTertiary}
                strokeWidth={2}
              />
              <Text variant="caption" color={comment.isAccepted ? 'success' : 'textSecondary'}>
                {comment.isAccepted ? t('community.unmarkAnswer') : t('community.markAnswer')}
              </Text>
            </PressableScale>
          ) : null}
        </View>
      </Card>
      {comment.replies.map((reply) => renderComment(reply, true))}
    </View>
  );

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: colors.bgCanvas }}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      {/* Header */}
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: spacing.sm,
          paddingTop: insets.top + spacing.xs,
          paddingHorizontal: spacing.gutter,
          paddingBottom: spacing.xs,
        }}
      >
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
        <Text variant="title3" numberOfLines={1} style={{ flex: 1 }}>
          {data.communityIcon ? `${data.communityIcon} ` : ''}
          {pickLocalized(data.communityName)}
        </Text>
        {isMine ? (
          <PressableScale onPress={onDelete} accessibilityLabel={t('community.delete')} hitSlop={8}>
            <Trash2 size={18} color={colors.textTertiary} />
          </PressableScale>
        ) : (
          <PressableScale onPress={onReport} accessibilityLabel={t('community.reportTitle')} hitSlop={8}>
            <Flag size={18} color={colors.textTertiary} />
          </PressableScale>
        )}
      </View>

      <ScrollView
        contentContainerStyle={{ padding: spacing.gutter, paddingTop: spacing.xs, gap: spacing.sm }}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        {/* Post */}
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs }}>
          <Avatar uri={data.author.avatarUrl} name={data.author.fullName} size={32} />
          <View style={{ flex: 1 }}>
            <Text variant="footnote">{data.author.fullName || data.author.username}</Text>
            <Text variant="caption" color="textTertiary">
              {timeAgo(data.createdAt)}
            </Text>
          </View>
          {data.type === 'question' ? (
            data.isAnswered ? (
              <Badge label={t('community.answered')} tone="success" />
            ) : (
              <Badge label={t('community.question')} />
            )
          ) : null}
        </View>

        <Text variant="title2">{data.title}</Text>
        {data.body ? <Text variant="body">{data.body}</Text> : null}

        {data.imageUrls.map((url) => (
          <Image
            key={url}
            source={{ uri: url }}
            style={{ width: '100%', height: 240, borderRadius: radius.sm }}
            contentFit="cover"
            transition={150}
            accessibilityIgnoresInvertColors
          />
        ))}

        {/* Poll */}
        {data.poll ? (
          <View style={{ gap: spacing.xs }}>
            {data.poll.options.map((option) => {
              const percent =
                data.poll!.totalVotes > 0
                  ? Math.round((option.votes / data.poll!.totalVotes) * 100)
                  : 0;
              const isMyChoice = data.poll!.myOptionId === option.id;
              return (
                <PressableScale
                  key={option.id}
                  disabled={data.poll!.isEnded || votePoll.isPending}
                  onPress={() => {
                    if (!requireFullUser()) return;
                    votePoll.mutate(option.id);
                  }}
                  accessibilityLabel={option.label}
                  style={{
                    borderWidth: 1.5,
                    borderColor: isMyChoice ? colors.primary : colors.borderSubtle,
                    borderRadius: radius.sm,
                    backgroundColor: colors.bgSurface,
                    overflow: 'hidden',
                  }}
                >
                  {showPollResults ? (
                    <View
                      style={{
                        position: 'absolute',
                        top: 0,
                        bottom: 0,
                        left: 0,
                        width: `${percent}%`,
                        backgroundColor: isMyChoice ? colors.primaryTint : colors.bgSunken,
                      }}
                    />
                  ) : null}
                  <View
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: spacing.xs,
                      paddingHorizontal: spacing.md,
                      paddingVertical: 12,
                    }}
                  >
                    <Text variant="callout" style={{ flex: 1 }}>
                      {option.label}
                    </Text>
                    {isMyChoice ? (
                      <CheckCircle2 size={16} color={colors.primary} strokeWidth={2} />
                    ) : null}
                    {showPollResults ? (
                      <Text variant="footnote" color="textSecondary" tabular>
                        {percent}%
                      </Text>
                    ) : null}
                  </View>
                </PressableScale>
              );
            })}
            <Text variant="caption" color="textTertiary">
              {t('community.pollVotes', { count: data.poll.totalVotes })}
              {data.poll.isEnded ? ` · ${t('community.pollEnded')}` : ''}
            </Text>
          </View>
        ) : null}

        {/* Vote bar */}
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              backgroundColor: colors.bgSunken,
              borderRadius: radius.full,
              paddingHorizontal: 8,
              paddingVertical: 4,
              gap: 4,
            }}
          >
            <PressableScale
              onPress={() => {
                if (!requireFullUser()) return;
                vote.mutate(data.myVote === 1 ? 0 : 1);
              }}
              accessibilityLabel={t('community.upvote')}
              hitSlop={8}
            >
              <ArrowBigUp
                size={24}
                color={data.myVote === 1 ? colors.primary : colors.textTertiary}
                fill={data.myVote === 1 ? colors.primary : 'transparent'}
                strokeWidth={1.75}
              />
            </PressableScale>
            <Text variant="subhead" tabular style={{ minWidth: 24, textAlign: 'center' }}>
              {score}
            </Text>
            <PressableScale
              onPress={() => {
                if (!requireFullUser()) return;
                vote.mutate(data.myVote === -1 ? 0 : -1);
              }}
              accessibilityLabel={t('community.downvote')}
              hitSlop={8}
            >
              <ArrowBigDown
                size={24}
                color={data.myVote === -1 ? colors.danger : colors.textTertiary}
                fill={data.myVote === -1 ? colors.danger : 'transparent'}
                strokeWidth={1.75}
              />
            </PressableScale>
          </View>
          <Text variant="footnote" color="textTertiary">
            {t('community.commentCount', { count: data.commentsCount })}
          </Text>
        </View>

        {/* Comments */}
        <View style={{ height: 1, backgroundColor: colors.borderSubtle, marginVertical: spacing.xs }} />
        {comments.isPending ? (
          <SkeletonRow />
        ) : (comments.data ?? []).length === 0 ? (
          <Text variant="footnote" color="textTertiary" align="center" style={{ paddingVertical: spacing.md }}>
            {t('community.noComments')}
          </Text>
        ) : (
          comments.data!.map((comment) => renderComment(comment))
        )}
      </ScrollView>

      {/* Composer */}
      <View
        style={{
          paddingHorizontal: spacing.gutter,
          paddingBottom: insets.bottom + spacing.xs,
          paddingTop: spacing.xs,
          gap: spacing.xxs,
        }}
      >
        {replyTo ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs }}>
            <Text variant="caption" color="textSecondary" style={{ flex: 1 }} numberOfLines={1}>
              {t('community.replyingTo', {
                name: replyTo.author.fullName || replyTo.author.username,
              })}
            </Text>
            <PressableScale onPress={() => setReplyTo(null)} accessibilityLabel={t('common.cancel')} hitSlop={8}>
              <X size={16} color={colors.textTertiary} />
            </PressableScale>
          </View>
        ) : null}
        <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: spacing.xs }}>
          <View
            style={{
              flex: 1,
              backgroundColor: colors.bgSunken,
              borderRadius: radius.lg,
              borderWidth: 1.5,
              borderColor: colors.borderSubtle,
              paddingHorizontal: spacing.md,
              maxHeight: 100,
            }}
          >
            <TextInput
              value={draft}
              onChangeText={setDraft}
              placeholder={t('community.commentPlaceholder')}
              placeholderTextColor={colors.textTertiary}
              multiline
              style={{
                color: colors.textPrimary,
                fontSize: 15,
                fontFamily: 'Inter_400Regular',
                paddingVertical: 10,
              }}
              accessibilityLabel={t('community.commentPlaceholder')}
            />
          </View>
          <PressableScale
            onPress={() => {
              if (!requireFullUser()) return;
              if (draft.trim()) addComment.mutate();
            }}
            disabled={!draft.trim() || addComment.isPending}
            accessibilityLabel={t('library.send')}
            style={{
              width: 44,
              height: 44,
              borderRadius: 22,
              backgroundColor: colors.primary,
              alignItems: 'center',
              justifyContent: 'center',
              opacity: draft.trim() && !addComment.isPending ? 1 : 0.5,
            }}
          >
            {addComment.isPending ? (
              <ActivityIndicator size="small" color={colors.textInverse} />
            ) : (
              <Send size={18} color={colors.textInverse} strokeWidth={2} />
            )}
          </PressableScale>
        </View>
      </View>
    </KeyboardAvoidingView>
  );
}
