import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { Ticket } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { AuthScaffold } from '@/features/auth/components/AuthScaffold';
import { qk } from '@/lib/query/keys';
import { Badge, Card, EmptyState, SkeletonRow, Text } from '@/shared/components/ui';
import { moduleAccents, useTheme } from '@/theme';

import { eventsRepository } from '../api/events.repository';

export function MyTicketsScreen() {
  const { t } = useTranslation();
  const { spacing } = useTheme();

  const tickets = useQuery({ queryKey: qk.events.tickets, queryFn: eventsRepository.myTickets });

  return (
    <AuthScaffold title={t('events.myTickets')}>
      {tickets.isPending ? (
        <View style={{ gap: spacing.sm }}>
          <SkeletonRow />
          <SkeletonRow />
        </View>
      ) : (tickets.data ?? []).length === 0 ? (
        <View style={{ height: 280 }}>
          <EmptyState
            art={<Ticket size={40} color={moduleAccents.events} strokeWidth={1.5} />}
            title={t('events.noTickets')}
            body={t('events.noTicketsBody')}
            actionLabel={t('events.title')}
            onAction={() => router.push('/events')}
          />
        </View>
      ) : (
        <View style={{ gap: spacing.xs }}>
          {tickets.data!.map((ticket) => (
            <Card
              key={ticket.ticketCode}
              onPress={() =>
                router.push({ pathname: '/events/[eventId]', params: { eventId: ticket.eventId } })
              }
              style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}
            >
              <View style={{ flex: 1 }}>
                <Text variant="subhead" numberOfLines={1}>
                  {ticket.event.title}
                </Text>
                <Text variant="caption" color="textTertiary">
                  {new Date(ticket.event.startsAt).toLocaleString()} · {ticket.event.venue}
                </Text>
              </View>
              {ticket.checkedInAt ? (
                <Badge label={t('events.checkedInShort')} tone="success" />
              ) : (
                <Badge label={t('events.validTicket')} />
              )}
            </Card>
          ))}
        </View>
      )}
    </AuthScaffold>
  );
}
