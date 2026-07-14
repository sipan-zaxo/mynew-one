import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocalSearchParams } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { Bookmark, Download, Heart, Send } from 'lucide-react-native';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { useAuthStore } from '@/features/auth';
import { AuthScaffold } from '@/features/auth/components/AuthScaffold';
import { AppError } from '@/lib/errors';
import { qk } from '@/lib/query/keys';
import {
  Avatar,
  Card,
  EmptyState,
  Input,
  PressableScale,
  RatingStars,
  SkeletonRow,
  Text,
} from '@/shared/components/ui';
import { toast } from '@/shared/store/ui.store';
import { useTheme } from '@/theme';

import { resourceRepository } from '../api/resource.repository';
import { TYPE_META } from '../components/ResourceCard';
import type { ResourceDetail } from '../types/library.types';

function ActionButton({
  icon: Icon,
  label,
  active,
  activeColor,
  onPress,
}: {
  icon: typeof Heart;
  label: string;
  active?: boolean;
  activeColor: string;
  onPress: () => void;
}) {
  const { colors, radius, spacing } = useTheme();
  return (
    <PressableScale
      onPress={onPress}
      accessibilityLabel={label}
      accessibilityState={{ selected: active }}
      style={{
        flex: 1,
        alignItems: 'center',
        gap: 4,
        paddingVertical: spacing.xs,
        borderRadius: radius.sm,
        backgroundColor: active ? `${activeColor}1F` : colors.bgSunken,
      }}
    >
      <Icon
        size={20}
        color={active ? activeColor : colors.textSecondary}
        fill={active ? activeColor : 'transparent'}
        strokeWidth={1.75}
      />
      <Text variant="caption" color={active ? 'textPrimary' : 'textSecondary'}>
        {label}
      </Text>
    </PressableScale>
  );
}

export function ResourceDetailScreen() {
  const { t } = useTranslation();
  const { colors, spacing, radius } = useTheme();
  const { resourceId } = useLocalSearchParams<{ resourceId: string }>();
  const queryClient = useQueryClient();
  const status = useAuthStore((s) => s.status);
  const [commentText, setCommentText] = useState('');

  const detail = useQuery({
    queryKey: qk.library.detail(resourceId!),
    queryFn: () => resourceRepository.getById(resourceId!),
  });

  const comments = useQuery({
    queryKey: qk.library.comments(resourceId!),
    queryFn: () => resourceRepository.getComments(resourceId!),
  });

  const guestGate = (): boolean => {
    if (status === 'guest') {
      toast.info(t('auth.guestGateBody'));
      return true;
    }
    return false;
  };

  const patchDetail = (patch: Partial<ResourceDetail>) => {
    queryClient.setQueryData<ResourceDetail>(qk.library.detail(resourceId!), (old) =>
      old ? { ...old, ...patch } : old,
    );
  };

  const like = useMutation({
    mutationFn: (liked: boolean) => resourceRepository.setLiked(resourceId!, liked),
    onMutate: (liked) => {
      patchDetail({
        isLiked: liked,
        likesCount: (detail.data?.likesCount ?? 0) + (liked ? 1 : -1),
      });
    },
    onError: (_, liked) => {
      patchDetail({ isLiked: !liked, likesCount: detail.data?.likesCount ?? 0 });
      toast.error(t('errors.generic'));
    },
  });

  const bookmark = useMutation({
    mutationFn: (b: boolean) => resourceRepository.setBookmarked(resourceId!, b),
    onMutate: (b) => patchDetail({ isBookmarked: b }),
    onError: (_, b) => {
      patchDetail({ isBookmarked: !b });
      toast.error(t('errors.generic'));
    },
  });

  const rate = useMutation({
    mutationFn: (stars: number) => resourceRepository.rate(resourceId!, stars),
    onSuccess: (_, stars) => {
      patchDetail({ myRating: stars });
      queryClient.invalidateQueries({ queryKey: qk.library.detail(resourceId!) });
      toast.success(t('library.rated'));
    },
    onError: (error) =>
      toast.error(t(error instanceof AppError ? error.messageKey : 'errors.generic')),
  });

  const open = useMutation({
    mutationFn: async () => {
      const url = await resourceRepository.getFileUrl(detail.data!);
      await resourceRepository.registerDownload(resourceId!);
      await WebBrowser.openBrowserAsync(url);
    },
    onError: (error) =>
      toast.error(t(error instanceof AppError ? error.messageKey : 'errors.generic')),
  });

  const addComment = useMutation({
    mutationFn: (body: string) => resourceRepository.addComment(resourceId!, body),
    onSuccess: () => {
      setCommentText('');
      queryClient.invalidateQueries({ queryKey: qk.library.comments(resourceId!) });
    },
    onError: (error) =>
      toast.error(t(error instanceof AppError ? error.messageKey : 'errors.generic')),
  });

  if (detail.isPending) {
    return (
      <AuthScaffold title="">
        <View style={{ gap: spacing.md }}>
          <SkeletonRow />
          <SkeletonRow />
        </View>
      </AuthScaffold>
    );
  }

  if (detail.isError || !detail.data) {
    return (
      <AuthScaffold title="">
        <EmptyState
          title={t('errors.notFound')}
          actionLabel={t('common.retry')}
          onAction={() => detail.refetch()}
        />
      </AuthScaffold>
    );
  }

  const resource = detail.data;
  const { icon: TypeIcon, accent } = TYPE_META[resource.type];

  return (
    <AuthScaffold title="">
      <View style={{ gap: spacing.lg }}>
        {/* Header */}
        <View style={{ flexDirection: 'row', gap: spacing.sm }}>
          <View
            style={{
              width: 56,
              height: 56,
              borderRadius: radius.md,
              backgroundColor: `${accent}1F`,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <TypeIcon size={28} color={accent} strokeWidth={1.75} />
          </View>
          <View style={{ flex: 1 }}>
            <Text variant="title2">{resource.title}</Text>
            <Text variant="footnote" color="textTertiary">
              {t(`library.types.${resource.type}`)}
              {resource.year ? ` · ${resource.year}` : ''}
              {' · '}
              {(resource.fileSize / 1048576).toFixed(1)} MB {resource.fileType.toUpperCase()}
            </Text>
          </View>
        </View>

        {resource.description ? (
          <Text variant="body" color="textSecondary">
            {resource.description}
          </Text>
        ) : null}

        {/* Uploader + rating summary */}
        <Card style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
          <Avatar uri={resource.uploaderAvatarUrl} name={resource.uploaderName} size={40} />
          <View style={{ flex: 1 }}>
            <Text variant="subhead">{resource.uploaderName}</Text>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs }}>
              <RatingStars value={resource.avgRating} />
              <Text variant="footnote" color="textTertiary" tabular>
                {resource.avgRating.toFixed(1)} ({resource.ratingsCount}) ·{' '}
                {t('library.downloads', { count: resource.downloadsCount })}
              </Text>
            </View>
          </View>
        </Card>

        {/* Actions */}
        <View style={{ flexDirection: 'row', gap: spacing.xs }}>
          <ActionButton
            icon={Download}
            label={open.isPending ? t('common.loading') : t('library.open')}
            activeColor={colors.primary}
            onPress={() => open.mutate()}
          />
          <ActionButton
            icon={Heart}
            label={String(resource.likesCount)}
            active={resource.isLiked}
            activeColor={colors.danger}
            onPress={() => {
              if (!guestGate()) like.mutate(!resource.isLiked);
            }}
          />
          <ActionButton
            icon={Bookmark}
            label={t('library.save')}
            active={resource.isBookmarked}
            activeColor={colors.xp}
            onPress={() => {
              if (!guestGate()) bookmark.mutate(!resource.isBookmarked);
            }}
          />
        </View>

        {/* My rating */}
        <Card style={{ alignItems: 'center', gap: spacing.xs }}>
          <Text variant="subhead" color="textSecondary">
            {resource.myRating ? t('library.yourRating') : t('library.rateThis')}
          </Text>
          <RatingStars
            value={resource.myRating ?? 0}
            size={28}
            onRate={(stars) => {
              if (!guestGate()) rate.mutate(stars);
            }}
          />
        </Card>

        {/* Comments */}
        <View style={{ gap: spacing.sm }}>
          <Text variant="title3">
            {t('library.comments')} ({resource.commentsCount})
          </Text>
          <View style={{ flexDirection: 'row', gap: spacing.xs, alignItems: 'center' }}>
            <View style={{ flex: 1 }}>
              <Input
                placeholder={t('library.commentPlaceholder')}
                value={commentText}
                onChangeText={setCommentText}
              />
            </View>
            <PressableScale
              onPress={() => {
                if (!guestGate() && commentText.trim()) addComment.mutate(commentText.trim());
              }}
              disabled={!commentText.trim() || addComment.isPending}
              accessibilityLabel={t('library.send')}
              style={{
                width: 48,
                height: 48,
                borderRadius: radius.sm,
                backgroundColor: colors.primary,
                alignItems: 'center',
                justifyContent: 'center',
                opacity: commentText.trim() ? 1 : 0.5,
              }}
            >
              <Send size={20} color={colors.textInverse} strokeWidth={2} />
            </PressableScale>
          </View>

          {comments.data?.map((comment) => (
            <Card key={comment.id} variant="outlined" style={{ gap: spacing.xs }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs }}>
                <Avatar uri={comment.authorAvatarUrl} name={comment.authorName} size={24} />
                <Text variant="subhead">{comment.authorName}</Text>
                <Text variant="caption" color="textTertiary">
                  {new Date(comment.createdAt).toLocaleDateString()}
                </Text>
              </View>
              <Text variant="callout">{comment.body}</Text>
            </Card>
          ))}
          {comments.data?.length === 0 ? (
            <Text variant="footnote" color="textTertiary" align="center">
              {t('library.noComments')}
            </Text>
          ) : null}
        </View>
      </View>
    </AuthScaffold>
  );
}
