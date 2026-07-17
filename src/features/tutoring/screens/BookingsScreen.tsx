import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CalendarCheck, Star } from 'lucide-react-native';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { TextInput, View } from 'react-native';

import { AuthScaffold } from '@/features/auth/components/AuthScaffold';
import { AppError } from '@/lib/errors';
import { qk } from '@/lib/query/keys';
import { Badge, Button, Card, Chip, EmptyState, PressableScale, SkeletonRow, Text } from '@/shared/components/ui';
import { toast } from '@/shared/store/ui.store';
import { moduleAccents, useTheme } from '@/theme';

import { tutorsRepository, type Booking, type BookingStatus } from '../api/tutors.repository';

const STATUS_TONES: Record<BookingStatus, 'primary' | 'success' | 'warning' | 'danger' | 'neutral'> = {
  requested: 'warning',
  accepted: 'primary',
  declined: 'danger',
  cancelled: 'neutral',
  completed: 'success',
  no_show: 'danger',
};

export function BookingsScreen() {
  const { t } = useTranslation();
  const { colors, spacing, radius } = useTheme();
  const queryClient = useQueryClient();
  const [side, setSide] = useState<'student' | 'tutor'>('student');
  const [reviewingId, setReviewingId] = useState<string | null>(null);
  const [stars, setStars] = useState(5);
  const [reviewBody, setReviewBody] = useState('');

  const bookings = useQuery({ queryKey: qk.tutoring.bookings, queryFn: tutorsRepository.myBookings });

  const refresh = () => queryClient.invalidateQueries({ queryKey: qk.tutoring.bookings });

  const setStatus = useMutation({
    mutationFn: ({ id, status }: { id: string; status: BookingStatus }) =>
      tutorsRepository.setBookingStatus(id, status),
    onSettled: refresh,
    onError: () => toast.error(t('errors.generic')),
  });

  const review = useMutation({
    mutationFn: (booking: Booking) => tutorsRepository.reviewBooking(booking, stars, reviewBody || undefined),
    onSuccess: () => {
      setReviewingId(null);
      setReviewBody('');
      setStars(5);
      refresh();
      toast.success(t('tutoring.reviewSaved'));
    },
    onError: (error) =>
      toast.error(t(error instanceof AppError ? error.messageKey : 'errors.generic')),
  });

  const rows = side === 'student' ? (bookings.data?.asStudent ?? []) : (bookings.data?.asTutor ?? []);

  const renderBooking = (booking: Booking) => (
    <Card key={booking.id} style={{ gap: spacing.xs }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs }}>
        <View style={{ flex: 1 }}>
          <Text variant="subhead" numberOfLines={1}>
            {side === 'student' ? booking.tutorName : booking.studentName}
          </Text>
          <Text variant="caption" color="textTertiary">
            {new Date(booking.startsAt).toLocaleString()} · {t('tutoring.minutes', { count: booking.durationMin })}
          </Text>
        </View>
        <Badge label={t(`tutoring.statuses.${booking.status}`)} tone={STATUS_TONES[booking.status]} />
      </View>
      {booking.note ? (
        <Text variant="footnote" color="textSecondary">
          {booking.note}
        </Text>
      ) : null}

      {/* Actions */}
      {side === 'tutor' && booking.status === 'requested' ? (
        <View style={{ flexDirection: 'row', gap: spacing.xs }}>
          <View style={{ flex: 1 }}>
            <Button label={t('tutoring.accept')} size="sm" fullWidth onPress={() => setStatus.mutate({ id: booking.id, status: 'accepted' })} />
          </View>
          <View style={{ flex: 1 }}>
            <Button label={t('tutoring.decline')} variant="danger" size="sm" fullWidth onPress={() => setStatus.mutate({ id: booking.id, status: 'declined' })} />
          </View>
        </View>
      ) : null}
      {side === 'tutor' && booking.status === 'accepted' ? (
        <Button label={t('tutoring.markCompleted')} variant="secondary" size="sm" fullWidth onPress={() => setStatus.mutate({ id: booking.id, status: 'completed' })} />
      ) : null}
      {side === 'student' && (booking.status === 'requested' || booking.status === 'accepted') ? (
        <Button label={t('common.cancel')} variant="ghost" size="sm" fullWidth onPress={() => setStatus.mutate({ id: booking.id, status: 'cancelled' })} />
      ) : null}

      {/* Review after completion */}
      {side === 'student' && booking.status === 'completed' && !booking.hasReview ? (
        reviewingId === booking.id ? (
          <View style={{ gap: spacing.xs }}>
            <View style={{ flexDirection: 'row', gap: 4, justifyContent: 'center' }}>
              {[1, 2, 3, 4, 5].map((i) => (
                <PressableScale key={i} onPress={() => setStars(i)} accessibilityLabel={`${i}`} hitSlop={6}>
                  <Star size={26} color={colors.warning} fill={i <= stars ? colors.warning : 'transparent'} />
                </PressableScale>
              ))}
            </View>
            <TextInput
              value={reviewBody}
              onChangeText={setReviewBody}
              placeholder={t('tutoring.reviewPlaceholder')}
              placeholderTextColor={colors.textTertiary}
              multiline
              maxLength={1000}
              style={{
                backgroundColor: colors.bgSunken,
                borderRadius: radius.sm,
                borderWidth: 1.5,
                borderColor: colors.borderSubtle,
                paddingHorizontal: spacing.md,
                paddingVertical: 10,
                minHeight: 60,
                textAlignVertical: 'top',
                color: colors.textPrimary,
                fontSize: 15,
                fontFamily: 'Inter_400Regular',
              }}
              accessibilityLabel={t('tutoring.reviewPlaceholder')}
            />
            <Button
              label={t('tutoring.submitReview')}
              size="sm"
              fullWidth
              loading={review.isPending}
              onPress={() => review.mutate(booking)}
            />
          </View>
        ) : (
          <Button
            label={t('tutoring.leaveReview')}
            variant="secondary"
            size="sm"
            fullWidth
            leftIcon={<Star size={14} color={colors.primaryText} strokeWidth={2} />}
            onPress={() => setReviewingId(booking.id)}
          />
        )
      ) : null}
    </Card>
  );

  return (
    <AuthScaffold title={t('tutoring.myBookings')}>
      <View style={{ gap: spacing.md }}>
        <View style={{ flexDirection: 'row', gap: spacing.xs }}>
          <Chip label={t('tutoring.asStudent')} selected={side === 'student'} onPress={() => setSide('student')} />
          <Chip label={t('tutoring.asTutor')} selected={side === 'tutor'} onPress={() => setSide('tutor')} />
        </View>

        {bookings.isPending ? (
          <View style={{ gap: spacing.sm }}>
            <SkeletonRow />
            <SkeletonRow />
          </View>
        ) : rows.length === 0 ? (
          <View style={{ height: 260 }}>
            <EmptyState
              art={<CalendarCheck size={40} color={moduleAccents.tutoring} strokeWidth={1.5} />}
              title={t('tutoring.noBookings')}
              body={t('tutoring.noBookingsBody')}
            />
          </View>
        ) : (
          <View style={{ gap: spacing.xs }}>{rows.map(renderBooking)}</View>
        )}
      </View>
    </AuthScaffold>
  );
}
