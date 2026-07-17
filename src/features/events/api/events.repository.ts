import { FunctionsHttpError } from '@supabase/supabase-js';

import { AppError, toAppError } from '@/lib/errors';
import { supabase } from '@/lib/supabase/client';

export const EVENT_TYPES = ['university', 'hackathon', 'seminar', 'competition', 'workshop'] as const;
export type EventType = (typeof EVENT_TYPES)[number];

export interface CampusEvent {
  id: string;
  organizerId: string;
  organizerName: string;
  type: EventType;
  title: string;
  description: string;
  coverUrl: string | null;
  venue: string;
  mapUrl: string | null;
  startsAt: string;
  endsAt: string | null;
  capacity: number | null;
  registrationsCount: number;
  status: 'draft' | 'published' | 'cancelled' | 'completed';
  createdAt: string;
}

export interface MyTicket {
  eventId: string;
  ticketCode: string;
  checkedInAt: string | null;
}

export type ScanResult =
  | { result: 'ok'; attendeeName: string }
  | { result: 'already_used'; attendeeName: string; checkedInAt: string }
  | { result: 'invalid' };

const EVENT_SELECT =
  'id, organizer_id, type, title, description, cover_path, venue, map_url, starts_at, ends_at, ' +
  'capacity, registrations_count, status, created_at, ' +
  'organizer:profiles!events_organizer_id_fkey(full_name, username)';

function mapEvent(row: any): CampusEvent {
  return {
    id: row.id,
    organizerId: row.organizer_id,
    organizerName: row.organizer?.full_name ?? row.organizer?.username ?? '',
    type: row.type,
    title: row.title,
    description: row.description,
    coverUrl: row.cover_path
      ? supabase.storage.from('event-covers').getPublicUrl(row.cover_path).data.publicUrl
      : null,
    venue: row.venue,
    mapUrl: row.map_url,
    startsAt: row.starts_at,
    endsAt: row.ends_at,
    capacity: row.capacity,
    registrationsCount: row.registrations_count,
    status: row.status,
    createdAt: row.created_at,
  };
}

async function requireUserId(): Promise<string> {
  const { data } = await supabase.auth.getSession();
  const userId = data.session?.user.id;
  if (!userId) throw new AppError('AUTH_INVALID_CREDENTIALS', 'errors.generic');
  return userId;
}

async function ticketError(error: unknown): Promise<AppError> {
  if (error instanceof FunctionsHttpError) {
    try {
      const body = await error.context.json();
      if (body?.error?.code === 'QUOTA_EXCEEDED') return new AppError('SERVER', 'events.full');
    } catch {
      // fall through
    }
  }
  return toAppError(error);
}

export const eventsRepository = {
  async upcoming(type?: EventType): Promise<CampusEvent[]> {
    let q = supabase
      .from('events')
      .select(EVENT_SELECT)
      .eq('status', 'published')
      .gte('starts_at', new Date(Date.now() - 6 * 3600_000).toISOString())
      .order('starts_at', { ascending: true })
      .limit(50);
    if (type) q = q.eq('type', type);
    const { data, error } = await q;
    if (error) throw toAppError(error);
    return (data as any[]).map(mapEvent);
  },

  async getById(id: string): Promise<{ event: CampusEvent; myTicket: MyTicket | null }> {
    const { data: sessionData } = await supabase.auth.getSession();
    const userId = sessionData.session?.user.id ?? null;
    const [eventRes, ticketRes] = await Promise.all([
      supabase.from('events').select(EVENT_SELECT).eq('id', id).single(),
      userId
        ? supabase
            .from('event_registrations')
            .select('event_id, ticket_code, checked_in_at')
            .eq('event_id', id)
            .eq('user_id', userId)
            .maybeSingle()
        : Promise.resolve({ data: null, error: null }),
    ]);
    if (eventRes.error) throw toAppError(eventRes.error);
    const ticket = ticketRes.data as any;
    return {
      event: mapEvent(eventRes.data),
      myTicket: ticket
        ? { eventId: ticket.event_id, ticketCode: ticket.ticket_code, checkedInAt: ticket.checked_in_at }
        : null,
    };
  },

  async myTickets(): Promise<(MyTicket & { event: CampusEvent })[]> {
    const userId = await requireUserId();
    const { data, error } = await supabase
      .from('event_registrations')
      .select(`event_id, ticket_code, checked_in_at, event:events(${EVENT_SELECT})`)
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .limit(50);
    if (error) throw toAppError(error);
    return (data as any[])
      .filter((row) => row.event)
      .map((row) => ({
        eventId: row.event_id,
        ticketCode: row.ticket_code,
        checkedInAt: row.checked_in_at,
        event: mapEvent(row.event),
      }));
  },

  async create(input: {
    type: EventType;
    title: string;
    description: string;
    venue: string;
    mapUrl?: string;
    startsAt: Date;
    endsAt?: Date;
    capacity?: number;
    cover?: { uri: string; mimeType: string };
  }): Promise<string> {
    const userId = await requireUserId();

    let coverPath: string | null = null;
    if (input.cover) {
      const ext = input.cover.mimeType === 'image/png' ? 'png' : 'jpg';
      coverPath = `${userId}/${Date.now()}.${ext}`;
      const response = await fetch(input.cover.uri);
      const body = await response.arrayBuffer();
      const { error: uploadError } = await supabase.storage
        .from('event-covers')
        .upload(coverPath, body, { contentType: input.cover.mimeType });
      if (uploadError) throw toAppError(uploadError);
    }

    const { data, error } = await supabase
      .from('events')
      .insert({
        organizer_id: userId,
        type: input.type,
        title: input.title.trim(),
        description: input.description.trim(),
        cover_path: coverPath,
        venue: input.venue.trim(),
        map_url: input.mapUrl?.trim() || null,
        starts_at: input.startsAt.toISOString(),
        ends_at: input.endsAt?.toISOString() ?? null,
        capacity: input.capacity ?? null,
      })
      .select('id')
      .single();
    if (error || !data) {
      if (coverPath) await supabase.storage.from('event-covers').remove([coverPath]);
      throw toAppError(error);
    }
    return data.id;
  },

  async register(eventId: string): Promise<string> {
    const { data, error } = await supabase.functions.invoke('event-tickets', {
      body: { action: 'issue', eventId },
    });
    if (error) throw await ticketError(error);
    return data.ticketCode as string;
  },

  async verifyTicket(code: string): Promise<ScanResult> {
    const { data, error } = await supabase.functions.invoke('event-tickets', {
      body: { action: 'verify', code },
    });
    if (error) throw await ticketError(error);
    return data as ScanResult;
  },

  async cancelEvent(eventId: string): Promise<void> {
    const { error } = await supabase.from('events').update({ status: 'cancelled' }).eq('id', eventId);
    if (error) throw toAppError(error);
  },
};
