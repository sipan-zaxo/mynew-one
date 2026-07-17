import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { Star } from 'lucide-react-native';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { TextInput, View } from 'react-native';

import { useAuthStore } from '@/features/auth';
import { AuthScaffold } from '@/features/auth/components/AuthScaffold';
import { AppError } from '@/lib/errors';
import { qk } from '@/lib/query/keys';
import { Avatar, Badge, Button, Card, Chip, DateTimeField, SkeletonRow, Text } from '@/shared/components/ui';
import { timeAgo } from '@/shared/lib/time';
import { toast } from '@/shared/store/ui.store';
import { useTheme } from '@/theme';

import { tutorsRepository } from '../api/tutors.repository';
import { rateLabel } from './TutorsScreen';

const DURATIONS = [30, 60, 90, 120] as const;

export function TutorDetailScreen() {
  const { t } = useTranslation();
  const { colors, spacing, radius } = useTheme();
  const queryClient = useQueryClient();
  const status = useAuthStore((s) => s.status);
  const myId = useAuthStore((s) => s.profile?.id);
  const { tutorId } = useLocalSearchParams<{ tutorId: string }>();

  const [startsAt, setStartsAt] = useState<Date | null>(null);
  const [duration, setDuration] = useState<number>(60);
  const [note, setNote] = useState('');

  const tutor = useQuery({
    queryKey: qk.tutoring.detail(tutorId ?? ''),
    queryFn: () => tutorsRepository.getById(tutorId!),
    enabled: !!tutorId,
  });

  const reviews = useQuery({
    queryKey: qk.tutoring.reviews(tutorId ?? ''),
    queryFn: () => tutorsRepository.reviews(tutorId!),
    enabled: !!tutorId,
  });

  const book = useMutation({
    mutationFn: () =>
      tutorsRepository.requestBooking({
        tutorId: tutorId!,
        startsAt: startsAt!,
        durationMin: duration,
        note: note || undefined,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: qk.tutoring.bookings });
      toast.success(t('tutoring.requested'));
      router.push('/tutors/bookings');
    },
    onError: (error) =>
      toast.error(t(error instanceof AppError ? error.messageKey : 'errors.generic')),
  });

  if (tutor.isPending) {
    return (
      <AuthScaffold title={t('tutoring.title')}>
        <View style={{ gap: spacing.sm }}>
          <SkeletonRow />
          <SkeletonRow />
        </View>
      </AuthScaffold>
    );
  }

  if (tutor.isError || !tutor.data) {
    return (
      <AuthScaffold title={t('tutoring.title')}>
        <Text variant="callout" color="textTertiary" align="center">
          {t('errors.generic')}
        </Text>
      </AuthScaffold>
    );
  }

  const data = tutor.data;
  const isMe = myId === data.userId;
  const canBook = status === 'signedIn' && !isMe && !!startsAt && startsAt > new Date();

  return (
    <AuthScaffold title={data.name || data.username} subtitle={data.headline}>
      <View style={{ gap: spacing.md }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
          <Avatar uri={data.avatarUrl} name={data.name || data.username} size={64} />
          <View style={{ flex: 1, gap: 4 }}>
            <Text variant="title3" color="primaryText" tabular>
              {rateLabel(data.hourlyRate, data.currency)}
            </Text>
            <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: spacing.xs }}>
              <Badge label={t(`tutoring.modes.${data.mode}`)} />
              {data.city ? <Badge label={data.city} tone="neutral" /> : null}
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
              <Star size={13} color={colors.warning} fill={colors.warning} />
              <Text variant="caption" color="textTertiary" tabular>
                {data.avgRating > 0 ? data.avgRating.toFixed(1) : t('tutoring.noRating')} ·{' '}
                {t('tutoring.reviews', { count: data.reviewsCount })} ·{' '}
                {t('tutoring.sessions', { count: data.sessionsCount })}
              </Text>
            </View>
          </View>
        </View>

        {data.about ? (
          <Text variant="body" color="textSecondary">
            {data.about}
          </Text>
        ) : null}

        {/* Booking */}
        {!isMe ? (
          <Card style={{ gap: spacing.sm }}>
            <Text variant="subhead">{t('tutoring.bookTitle')}</Text>
            <DateTimeField
              label={t('tutoring.whenPlaceholder')}
              value={startsAt}
              onChange={setStartsAt}
              minimumDate={new Date()}
            />
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs }}>
              {DURATIONS.map((minutes) => (
                <Chip
                  key={minutes}
                  label={t('tutoring.minutes', { count: minutes })}
                  selected={duration === minutes}
                  onPress={() => setDuration(minutes)}
                />
              ))}
            </View>
            <TextInput
              value={note}
              onChangeText={setNote}
              placeholder={t('tutoring.notePlaceholder')}
              placeholderTextColor={colors.textTertiary}
              multiline
              maxLength={1000}
              style={{
                backgroundColor: colors.bgSunken,
                borderRadius: radius.sm,
                borderWidth: 1.5,
                borderColor: colors.borderSubtle,
                paddingHorizontal: spacing.md,
                paddingVertical: 12,
                minHeight: 70,
                textAlignVertical: 'top',
                color: colors.textPrimary,
                fontSize: 15,
                fontFamily: 'Inter_400Regular',
              }}
              accessibilityLabel={t('tutoring.notePlaceholder')}
            />
            <Button
              label={t('tutoring.requestBooking')}
              variant="gradient"
              size="lg"
              fullWidth
              disabled={!canBook || book.isPending}
              loading={book.isPending}
              onPress={() => {
                if (status === 'guest') {
                  toast.info(t('auth.guestGateBody'));
                  return;
                }
                book.mutate();
              }}
            />
          </Card>
        ) : (
          <Button
            label={t('tutoring.editProfile')}
            variant="secondary"
            fullWidth
            onPress={() => router.push('/tutors/become')}
          />
        )}

        {/* Reviews */}
        <View style={{ gap: spacing.xs }}>
          <Text variant="title3">{t('tutoring.reviewsTitle')}</Text>
          {(reviews.data ?? []).length === 0 ? (
            <Text variant="footnote" color="textTertiary">
              {t('tutoring.noReviews')}
            </Text>
          ) : (
            reviews.data!.map((review) => (
              <Card key={review.bookingId} variant="outlined" style={{ gap: spacing.xxs }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs }}>
                  <View style={{ flexDirection: 'row' }}>
                    {[1, 2, 3, 4, 5].map((i) => (
                      <Star
                        key={i}
                        size={13}
                        color={colors.warning}
                        fill={i <= review.stars ? colors.warning : 'transparent'}
                      />
                    ))}
                  </View>
                  <Text variant="caption" color="textTertiary" style={{ flex: 1 }}>
                    {review.studentName} · {timeAgo(review.createdAt)}
                  </Text>
                </View>
                {review.body ? (
                  <Text variant="footnote" color="textSecondary">
                    {review.body}
                  </Text>
                ) : null}
              </Card>
            ))
          )}
        </View>
      </View>
    </AuthScaffold>
  );
}
