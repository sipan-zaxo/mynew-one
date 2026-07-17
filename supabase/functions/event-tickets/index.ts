// UniHub event-tickets — HMAC-signed tickets + organizer check-in (docs/08).
// issue:  registers the caller for an event and returns a signed ticket code.
// verify: organizer-only; validates the signature and marks check-in.
// Codes: "<registrationId>.<hmac16>" — forging one requires EVENT_TICKET_SECRET.

import { createClient } from 'jsr:@supabase/supabase-js@2';

import { corsHeaders, corsPreflight, errorResponse } from '../_shared/cors.ts';

const TICKET_SECRET = Deno.env.get('EVENT_TICKET_SECRET') ?? '';

async function hmacHex(message: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(TICKET_SECRET),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const signature = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(message));
  return Array.from(new Uint8Array(signature).slice(0, 16))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

Deno.serve(async (req) => {
  const preflight = corsPreflight(req);
  if (preflight) return preflight;

  if (!TICKET_SECRET) return errorResponse('INTERNAL', 'EVENT_TICKET_SECRET is not configured', 500);

  const authHeader = req.headers.get('Authorization') ?? '';
  const userClient = createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_ANON_KEY')!,
    { global: { headers: { Authorization: authHeader } } },
  );
  const {
    data: { user },
  } = await userClient.auth.getUser();
  if (!user) return errorResponse('UNAUTHORIZED', 'Sign in required', 401);
  if (user.is_anonymous) return errorResponse('FORBIDDEN', 'Guests cannot register', 403);

  const admin = createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
  );

  let body: { action?: string; eventId?: string; code?: string };
  try {
    body = await req.json();
  } catch {
    return errorResponse('VALIDATION_FAILED', 'Invalid JSON body', 400);
  }

  // ── Issue ─────────────────────────────────────────────────────────────────
  if (body.action === 'issue') {
    if (!body.eventId) return errorResponse('VALIDATION_FAILED', 'eventId required', 400);

    const { data: event } = await admin
      .from('events')
      .select('id, status, starts_at, capacity, registrations_count, organizer_id')
      .eq('id', body.eventId)
      .single();
    if (!event || event.status !== 'published') {
      return errorResponse('NOT_FOUND', 'Event not found', 404);
    }
    if (new Date(event.starts_at) < new Date()) {
      return errorResponse('VALIDATION_FAILED', 'Event already started', 400);
    }

    // Idempotent: return the existing ticket if already registered.
    const { data: existing } = await admin
      .from('event_registrations')
      .select('id, ticket_code')
      .eq('event_id', event.id)
      .eq('user_id', user.id)
      .maybeSingle();
    if (existing) return json({ ticketCode: existing.ticket_code });

    if (event.capacity && event.registrations_count >= event.capacity) {
      return errorResponse('QUOTA_EXCEEDED', 'Event is full', 409);
    }

    const registrationId = crypto.randomUUID();
    const signature = await hmacHex(`${registrationId}:${event.id}:${user.id}`);
    const ticketCode = `${registrationId}.${signature}`;

    const { error } = await admin.from('event_registrations').insert({
      id: registrationId,
      event_id: event.id,
      user_id: user.id,
      ticket_code: ticketCode,
    });
    if (error) return errorResponse('INTERNAL', 'Could not register', 500);
    return json({ ticketCode });
  }

  // ── Verify (organizer check-in) ───────────────────────────────────────────
  if (body.action === 'verify') {
    const code = (body.code ?? '').trim();
    const [registrationId] = code.split('.');
    if (!registrationId) return json({ result: 'invalid' });

    const { data: registration } = await admin
      .from('event_registrations')
      .select(
        'id, event_id, user_id, ticket_code, checked_in_at, ' +
          'event:events(organizer_id, title), attendee:profiles!event_registrations_user_id_fkey(full_name, username)',
      )
      .eq('id', registrationId)
      .maybeSingle();

    if (!registration) return json({ result: 'invalid' });
    const eventRow = registration.event as unknown as { organizer_id: string; title: string };
    if (eventRow.organizer_id !== user.id) {
      return errorResponse('FORBIDDEN', 'Only the organizer can scan tickets', 403);
    }

    const expected = await hmacHex(
      `${registration.id}:${registration.event_id}:${registration.user_id}`,
    );
    if (registration.ticket_code !== `${registration.id}.${expected}` || code !== registration.ticket_code) {
      return json({ result: 'invalid' });
    }

    const attendee = registration.attendee as unknown as { full_name: string; username: string };
    if (registration.checked_in_at) {
      return json({
        result: 'already_used',
        attendeeName: attendee?.full_name ?? attendee?.username ?? '',
        checkedInAt: registration.checked_in_at,
      });
    }

    await admin
      .from('event_registrations')
      .update({ checked_in_at: new Date().toISOString() })
      .eq('id', registration.id);

    return json({
      result: 'ok',
      attendeeName: attendee?.full_name ?? attendee?.username ?? '',
    });
  }

  return errorResponse('VALIDATION_FAILED', 'Unknown action', 400);
});
