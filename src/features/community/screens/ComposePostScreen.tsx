import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { router } from 'expo-router';
import { BarChart3, HelpCircle, ImagePlus, Type, X } from 'lucide-react-native';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { TextInput, View } from 'react-native';

import { AuthScaffold } from '@/features/auth/components/AuthScaffold';
import { AppError } from '@/lib/errors';
import { pickLocalized } from '@/lib/i18n';
import { qk } from '@/lib/query/keys';
import { Button, Chip, PressableScale, Text } from '@/shared/components/ui';
import { toast } from '@/shared/store/ui.store';
import { useTheme } from '@/theme';

import { communityRepository } from '../api/community.repository';
import type { PostType } from '../types/community.types';

const TYPE_OPTIONS: { type: PostType; icon: typeof Type }[] = [
  { type: 'text', icon: Type },
  { type: 'question', icon: HelpCircle },
  { type: 'poll', icon: BarChart3 },
  { type: 'image', icon: ImagePlus },
];
const POLL_DURATIONS = [1, 3, 7] as const;
const MAX_IMAGES = 4;

export function ComposePostScreen() {
  const { t } = useTranslation();
  const { colors, spacing, radius } = useTheme();
  const queryClient = useQueryClient();

  const [communityId, setCommunityId] = useState<string | null>(null);
  const [type, setType] = useState<PostType>('text');
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [pollOptions, setPollOptions] = useState<string[]>(['', '']);
  const [pollDuration, setPollDuration] = useState<number>(3);
  const [images, setImages] = useState<{ uri: string; mimeType: string }[]>([]);

  const communities = useQuery({
    queryKey: qk.community.communities,
    queryFn: communityRepository.listCommunities,
  });

  // Joined communities first — posting auto-joins either way.
  const communityChoices = [...(communities.data ?? [])].sort(
    (a, b) => Number(b.isJoined) - Number(a.isJoined),
  );

  const create = useMutation({
    mutationFn: () =>
      communityRepository.createPost({
        communityId: communityId!,
        type,
        title,
        body: body || undefined,
        pollOptions: type === 'poll' ? pollOptions : undefined,
        pollDurationDays: pollDuration,
        images: type === 'image' ? images : undefined,
      }),
    onSuccess: (postId) => {
      queryClient.invalidateQueries({ queryKey: ['community', 'feed'] });
      queryClient.invalidateQueries({ queryKey: qk.community.communities });
      router.replace({ pathname: '/community/post/[postId]', params: { postId } });
    },
    onError: (error) =>
      toast.error(t(error instanceof AppError ? error.messageKey : 'errors.generic')),
  });

  const pickImages = async () => {
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsMultipleSelection: true,
      selectionLimit: MAX_IMAGES - images.length,
      quality: 0.8,
    });
    if (result.canceled) return;
    const picked = result.assets.map((a) => ({
      uri: a.uri,
      mimeType: a.mimeType ?? 'image/jpeg',
    }));
    setImages((prev) => [...prev, ...picked].slice(0, MAX_IMAGES));
  };

  const titleValid = title.trim().length >= 3;
  const pollValid =
    type !== 'poll' || pollOptions.filter((o) => o.trim().length > 0).length >= 2;
  const imagesValid = type !== 'image' || images.length > 0;
  const canSubmit = !!communityId && titleValid && pollValid && imagesValid && !create.isPending;

  const inputStyle = {
    backgroundColor: colors.bgSunken,
    borderRadius: radius.sm,
    borderWidth: 1.5,
    borderColor: colors.borderSubtle,
    paddingHorizontal: spacing.md,
    paddingVertical: 12,
    color: colors.textPrimary,
    fontSize: 15,
    fontFamily: 'Inter_400Regular',
  } as const;

  return (
    <AuthScaffold title={t('community.newPost')}>
      <View style={{ gap: spacing.md }}>
        {/* Community */}
        <View style={{ gap: spacing.xs }}>
          <Text variant="subhead">{t('community.pickCommunity')}</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs }}>
            {communityChoices.map((community) => (
              <Chip
                key={community.id}
                label={`${community.icon ?? ''} ${pickLocalized(community.name)}`.trim()}
                selected={communityId === community.id}
                onPress={() => setCommunityId(community.id)}
              />
            ))}
          </View>
        </View>

        {/* Type */}
        <View style={{ flexDirection: 'row', gap: spacing.xs }}>
          {TYPE_OPTIONS.map(({ type: postType, icon: Icon }) => (
            <PressableScale
              key={postType}
              onPress={() => setType(postType)}
              accessibilityLabel={t(`community.types.${postType}`)}
              style={{
                flex: 1,
                alignItems: 'center',
                gap: 4,
                paddingVertical: spacing.xs,
                borderRadius: radius.sm,
                borderWidth: 1.5,
                borderColor: type === postType ? colors.primary : colors.borderSubtle,
                backgroundColor: type === postType ? colors.primaryTint : colors.bgSurface,
              }}
            >
              <Icon
                size={18}
                color={type === postType ? colors.primaryText : colors.textTertiary}
                strokeWidth={2}
              />
              <Text
                variant="caption"
                color={type === postType ? 'primaryText' : 'textTertiary'}
                numberOfLines={1}
              >
                {t(`community.types.${postType}`)}
              </Text>
            </PressableScale>
          ))}
        </View>

        {/* Title + body */}
        <TextInput
          value={title}
          onChangeText={setTitle}
          placeholder={t(type === 'question' ? 'community.questionPlaceholder' : 'community.titlePlaceholder')}
          placeholderTextColor={colors.textTertiary}
          maxLength={300}
          style={inputStyle}
          accessibilityLabel={t('community.titlePlaceholder')}
        />
        <TextInput
          value={body}
          onChangeText={setBody}
          placeholder={t('community.bodyPlaceholder')}
          placeholderTextColor={colors.textTertiary}
          multiline
          style={[inputStyle, { minHeight: 110, textAlignVertical: 'top' }]}
          accessibilityLabel={t('community.bodyPlaceholder')}
        />

        {/* Poll builder */}
        {type === 'poll' ? (
          <View style={{ gap: spacing.xs }}>
            <Text variant="subhead">{t('community.pollOptions')}</Text>
            {pollOptions.map((option, i) => (
              <View key={i} style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs }}>
                <TextInput
                  value={option}
                  onChangeText={(text) =>
                    setPollOptions((prev) => prev.map((o, j) => (j === i ? text : o)))
                  }
                  placeholder={t('community.optionPlaceholder', { number: i + 1 })}
                  placeholderTextColor={colors.textTertiary}
                  maxLength={100}
                  style={[inputStyle, { flex: 1 }]}
                  accessibilityLabel={t('community.optionPlaceholder', { number: i + 1 })}
                />
                {pollOptions.length > 2 ? (
                  <PressableScale
                    onPress={() => setPollOptions((prev) => prev.filter((_, j) => j !== i))}
                    accessibilityLabel={t('common.cancel')}
                    hitSlop={8}
                  >
                    <X size={18} color={colors.textTertiary} />
                  </PressableScale>
                ) : null}
              </View>
            ))}
            {pollOptions.length < 5 ? (
              <Button
                label={t('community.addOption')}
                variant="ghost"
                size="sm"
                onPress={() => setPollOptions((prev) => [...prev, ''])}
              />
            ) : null}
            <View style={{ flexDirection: 'row', gap: spacing.xs, alignItems: 'center' }}>
              <Text variant="footnote" color="textSecondary">
                {t('community.pollDuration')}
              </Text>
              {POLL_DURATIONS.map((days) => (
                <Chip
                  key={days}
                  label={t('community.days', { count: days })}
                  selected={pollDuration === days}
                  onPress={() => setPollDuration(days)}
                />
              ))}
            </View>
          </View>
        ) : null}

        {/* Image picker */}
        {type === 'image' ? (
          <View style={{ gap: spacing.xs }}>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs }}>
              {images.map((image, i) => (
                <View key={image.uri} style={{ position: 'relative' }}>
                  <Image
                    source={{ uri: image.uri }}
                    style={{ width: 76, height: 76, borderRadius: radius.sm }}
                    contentFit="cover"
                    accessibilityIgnoresInvertColors
                  />
                  <PressableScale
                    onPress={() => setImages((prev) => prev.filter((_, j) => j !== i))}
                    accessibilityLabel={t('common.cancel')}
                    hitSlop={8}
                    style={{
                      position: 'absolute',
                      top: -6,
                      right: -6,
                      backgroundColor: colors.danger,
                      borderRadius: 10,
                      width: 20,
                      height: 20,
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <X size={12} color={colors.textInverse} strokeWidth={2.5} />
                  </PressableScale>
                </View>
              ))}
              {images.length < MAX_IMAGES ? (
                <PressableScale
                  onPress={pickImages}
                  accessibilityLabel={t('community.addImages')}
                  style={{
                    width: 76,
                    height: 76,
                    borderRadius: radius.sm,
                    borderWidth: 1.5,
                    borderStyle: 'dashed',
                    borderColor: colors.borderSubtle,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <ImagePlus size={22} color={colors.textTertiary} strokeWidth={1.75} />
                </PressableScale>
              ) : null}
            </View>
          </View>
        ) : null}

        <Button
          label={t('community.publish')}
          variant="gradient"
          size="lg"
          fullWidth
          disabled={!canSubmit}
          loading={create.isPending}
          onPress={() => create.mutate()}
        />
      </View>
    </AuthScaffold>
  );
}
