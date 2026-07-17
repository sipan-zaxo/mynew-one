import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { CalendarDays, MapPin, ScanLine, Ticket, XCircle } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
import { Alert, View } from 'react-native';
import QRCode from 'react-native-qrcode-svg';

import { useAuthStore } from '@/features/auth';
import { AuthScaffold } from '@/features/auth/components/AuthScaffold';
import { AppError } from '@/lib/errors';
import { qk } from '@/lib/query/keys';
import { Badge, Button, Card, SkeletonRow, Text } from '@/shared/components/ui';
import { toast } from '@/shared/store/ui.store';
import { useTheme } from '@/theme';

import { eventsRepository } from '../api/events.repository';

export function EventDetailScreen() {
  const { t } = useTranslation();
  const { colors, spacing, radius } = useTheme();
  const queryClient = useQueryClient();
  const status = useAuthStore((s) => s.status);
  const myId = useAuthStore((s) => s.profile?.id);
  const { eventId } = useLocalSearchParams<{ eventId: string }>();

  const detail = useQuery({
    queryKey: qk.events.detail(eventId ?? ''),
    queryFn: () => eventsRepository.getById(eventId!),
    enabled: !!eventId,
  });

  const register = useMutation({
    mutationFn: () => eventsRepository.register(eventId!),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: qk.events.detail(eventId ?? '') });
      queryClient.invalidateQueries({ queryKey: qk.events.tickets });
      queryClient.invalidateQueries({ queryKey: ['events', 'list'] });
      toast.success(t('events.registered'));
    },
    onError: (error) =>
      toast.error(t(error instanceof AppError ? error.messageKey : 'errors.generic')),
  });

  const cancel = useMutation({
    mutationFn: () => eventsRepository.cancelEvent(eventId!),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['events'] });
      router.back();
    },
    onError: () => toast.error(t('errors.generic')),
  });

  if (detail.isPending) {
    return (
      <AuthScaffold title={t('events.title')}>
        <View style={{ gap: spacing.sm }}>
          <SkeletonRow />
          <SkeletonRow />
        </View>
      </AuthScaffold>
    );
  }

  if (detail.isError || !detail.data) {
    return (
      <AuthScaffold title={t('events.title')}>
        <Text variant="callout" color="textTertiary" align="center">
          {t('errors.generic')}
        </Text>
      </AuthScaffold>
    );
  }

  const { event, myTicket } = detail.data;
  const isOrganizer = myId === event.organizerId;
  const startsAt = new Date(event.startsAt);
  const isPast = startsAt < new Date();
  const isFull = !!event.capacity && event.registrationsCount >= event.capacity;

  const onCancelEvent = () => {
    Alert.alert(t('events.cancelTitle'), t('events.cancelBody'), [
      { text: t('common.cancel'), style: 'cancel' },
      { text: t('events.cancelConfirm'), style: 'destructive', onPress: () => cancel.mutate() },
    ]);
  };

  return (
    <AuthScaffold title={event.title} subtitle={t(`events.types.${event.type}`)}>
      <View style={{ gap: spacing.md }}>
        {event.coverUrl ? (
          <Image
            source={{ uri: event.coverUrl }}
            style={{ width: '100%', height: 180, borderRadius: radius.md }}
            contentFit="cover"
            transition={150}
            accessibilityIgnoresInvertColors
          />
        ) : null}

        <View style={{ gap: spacing.xs }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs }}>
            <CalendarDays size={16} color={colors.primaryText} strokeWidth={2} />
            <Text variant="callout" color="primaryText">
              {startsAt.toLocaleString()}
              {event.endsAt ? ` – ${new Date(event.endsAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}` : ''}
            </Text>
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs }}>
            <MapPin size={16} color={colors.textSecondary} strokeWidth={2} />
            <Text variant="callout" color="textSecondary" style={{ flex: 1 }}>
              {event.venue}
            </Text>
            {event.mapUrl ? (
              <Button
                label={t('events.map')}
                variant="ghost"
                size="sm"
                onPress={() => WebBrowser.openBrowserAsync(event.mapUrl!)}
              />
            ) : null}
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs }}>
            <Badge
              label={t('events.going', { count: event.registrationsCount }) + (event.capacity ? ` / ${event.capacity}` : '')}
              tone={isFull ? 'warning' : 'primary'}
            />
            <Text variant="caption" color="textTertiary">
              {t('events.by', { name: event.organizerName })}
            </Text>
          </View>
        </View>

        <Text variant="body" color="textSecondary">
          {event.description}
        </Text>

        {/* Ticket / actions */}
        {isOrganizer ? (
          <View style={{ gap: spacing.xs }}>
            <Button
              label={t('events.scanTickets')}
              variant="gradient"
              size="lg"
              fullWidth
              leftIcon={<ScanLine size={18} color="#FFFFFF" strokeWidth={2} />}
              onPress={() => router.push({ pathname: '/events/scan/[eventId]', params: { eventId: event.id } })}
            />
            {event.status === 'published' ? (
              <Button
                label={t('events.cancelConfirm')}
                variant="danger"
                fullWidth
                leftIcon={<XCircle size={18} color="#FFFFFF" strokeWidth={2} />}
                loading={cancel.isPending}
                onPress={onCancelEvent}
              />
            ) : null}
          </View>
        ) : myTicket ? (
          <Card style={{ alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.lg }}>
            <Text variant="subhead">{t('events.yourTicket')}</Text>
            <View style={{ padding: spacing.sm, backgroundColor: '#FFFFFF', borderRadius: radius.sm }}>
              <QRCode value={myTicket.ticketCode} size={180} />
            </View>
            <Text variant="caption" color="textTertiary" align="center">
              {myTicket.checkedInAt ? t('events.checkedIn') : t('events.showAtEntrance')}
            </Text>
          </Card>
        ) : (
          <Button
            label={isFull ? t('events.full') : t('events.register')}
            variant="gradient"
            size="lg"
            fullWidth
            leftIcon={<Ticket size={18} color="#FFFFFF" strokeWidth={2} />}
            disabled={isPast || isFull || status === 'guest' || event.status !== 'published'}
            loading={register.isPending}
            onPress={() => {
              if (status === 'guest') {
                toast.info(t('auth.guestGateBody'));
                return;
              }
              register.mutate();
            }}
          />
        )}
      </View>
    </AuthScaffold>
  );
}
