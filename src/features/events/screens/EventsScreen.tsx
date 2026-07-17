import { useQuery } from '@tanstack/react-query';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { ArrowLeft, ArrowRight, CalendarDays, Plus, Ticket } from 'lucide-react-native';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { I18nManager, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useAuthStore } from '@/features/auth';
import { qk } from '@/lib/query/keys';
import { Badge, Card, Chip, EmptyState, PressableScale, SkeletonRow, Text } from '@/shared/components/ui';
import { toast } from '@/shared/store/ui.store';
import { minTouchTarget, moduleAccents, useTheme } from '@/theme';

import { eventsRepository, EVENT_TYPES, type EventType } from '../api/events.repository';

function eventDateLabel(iso: string): string {
  const date = new Date(iso);
  return `${date.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })} · ${date.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })}`;
}

export function EventsScreen() {
  const { t } = useTranslation();
  const { colors, spacing, radius } = useTheme();
  const insets = useSafeAreaInsets();
  const status = useAuthStore((s) => s.status);
  const [type, setType] = useState<EventType | undefined>(undefined);
  const BackIcon = I18nManager.isRTL ? ArrowRight : ArrowLeft;

  const events = useQuery({
    queryKey: qk.events.list(type ?? null),
    queryFn: () => eventsRepository.upcoming(type),
  });

  const requireFullUser = (): boolean => {
    if (status === 'guest') {
      toast.info(t('auth.guestGateBody'));
      return false;
    }
    return true;
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.bgCanvas }}>
      <View style={{ paddingTop: insets.top + spacing.md, paddingHorizontal: spacing.gutter, gap: spacing.sm }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
          {router.canGoBack() ? (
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
          ) : null}
          <Text variant="title1" style={{ flex: 1 }}>
            {t('events.title')}
          </Text>
          <PressableScale
            onPress={() => {
              if (requireFullUser()) router.push('/events/tickets');
            }}
            accessibilityLabel={t('events.myTickets')}
            style={{
              width: 44,
              height: 44,
              borderRadius: radius.sm,
              backgroundColor: colors.bgSurface,
              borderWidth: 1,
              borderColor: colors.borderSubtle,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Ticket size={20} color={colors.textPrimary} strokeWidth={2} />
          </PressableScale>
          <PressableScale
            onPress={() => {
              if (requireFullUser()) router.push('/events/create');
            }}
            accessibilityLabel={t('events.create')}
            style={{
              width: 44,
              height: 44,
              borderRadius: radius.sm,
              backgroundColor: colors.primary,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Plus size={22} color={colors.textInverse} strokeWidth={2.25} />
          </PressableScale>
        </View>

        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
          <View style={{ flexDirection: 'row', gap: spacing.xs }}>
            <Chip label={t('events.all')} selected={!type} onPress={() => setType(undefined)} />
            {EVENT_TYPES.map((et) => (
              <Chip
                key={et}
                label={t(`events.types.${et}`)}
                selected={type === et}
                onPress={() => setType(type === et ? undefined : et)}
              />
            ))}
          </View>
        </ScrollView>
      </View>

      <ScrollView
        contentContainerStyle={{ padding: spacing.gutter, paddingBottom: insets.bottom + 40, gap: spacing.sm }}
        showsVerticalScrollIndicator={false}
      >
        {events.isPending ? (
          <View style={{ gap: spacing.sm }}>
            <SkeletonRow />
            <SkeletonRow />
          </View>
        ) : (events.data ?? []).length === 0 ? (
          <View style={{ height: 320 }}>
            <EmptyState
              art={<CalendarDays size={40} color={moduleAccents.events} strokeWidth={1.5} />}
              title={t('events.emptyTitle')}
              body={t('events.emptyBody')}
              actionLabel={status === 'guest' ? undefined : t('events.create')}
              onAction={status === 'guest' ? undefined : () => router.push('/events/create')}
            />
          </View>
        ) : (
          events.data!.map((event) => (
            <Card
              key={event.id}
              onPress={() => router.push({ pathname: '/events/[eventId]', params: { eventId: event.id } })}
              style={{ padding: 0, overflow: 'hidden' }}
            >
              {event.coverUrl ? (
                <Image
                  source={{ uri: event.coverUrl }}
                  style={{ width: '100%', height: 140 }}
                  contentFit="cover"
                  transition={150}
                  accessibilityIgnoresInvertColors
                />
              ) : null}
              <View style={{ padding: spacing.sm, gap: spacing.xxs }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs }}>
                  <Text variant="subhead" style={{ flex: 1 }} numberOfLines={1}>
                    {event.title}
                  </Text>
                  <Badge label={t(`events.types.${event.type}`)} tone="neutral" />
                </View>
                <Text variant="footnote" color="primaryText">
                  {eventDateLabel(event.startsAt)}
                </Text>
                <Text variant="caption" color="textTertiary" numberOfLines={1}>
                  {event.venue} · {t('events.going', { count: event.registrationsCount })}
                  {event.capacity ? ` / ${event.capacity}` : ''}
                </Text>
              </View>
            </Card>
          ))
        )}
      </ScrollView>
    </View>
  );
}
