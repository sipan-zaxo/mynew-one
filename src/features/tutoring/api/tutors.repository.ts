import { AppError, toAppError } from '@/lib/errors';
import { supabase } from '@/lib/supabase/client';

export type TutorMode = 'online' | 'in_person' | 'both';
export type BookingStatus =
  | 'requested'
  | 'accepted'
  | 'declined'
  | 'cancelled'
  | 'completed'
  | 'no_show';

export interface Tutor {
  userId: string;
  name: string;
  username: string;
  avatarUrl: string | null;
  headline: string;
  about: string | null;
  hourlyRate: number;
  currency: 'IQD' | 'USD';
  mode: TutorMode;
  city: string | null;
  avgRating: number;
  reviewsCount: number;
  sessionsCount: number;
  isActive: boolean;
}

export interface TutorReview {
  bookingId: string;
  studentName: string;
  stars: number;
  body: string | null;
  createdAt: string;
}

export interface Booking {
  id: string;
  tutorId: string;
  tutorName: string;
  studentId: string;
  studentName: string;
  startsAt: string;
  durationMin: number;
  note: string | null;
  status: BookingStatus;
  hasReview: boolean;
}

const TUTOR_SELECT =
  'user_id, headline, about, hourly_rate, currency, mode, city, avg_rating, reviews_count, ' +
  'sessions_count, is_active, profile:profiles!tutor_profiles_user_id_fkey(full_name, username, avatar_url)';

function mapTutor(row: any): Tutor {
  return {
    userId: row.user_id,
    name: row.profile?.full_name ?? '',
    username: row.profile?.username ?? '',
    avatarUrl: row.profile?.avatar_url ?? null,
    headline: row.headline,
    about: row.about,
    hourlyRate: Number(row.hourly_rate),
    currency: row.currency,
    mode: row.mode,
    city: row.city,
    avgRating: Number(row.avg_rating),
    reviewsCount: row.reviews_count,
    sessionsCount: row.sessions_count,
    isActive: row.is_active,
  };
}

async function requireUserId(): Promise<string> {
  const { data } = await supabase.auth.getSession();
  const userId = data.session?.user.id;
  if (!userId) throw new AppError('AUTH_INVALID_CREDENTIALS', 'errors.generic');
  return userId;
}

export const tutorsRepository = {
  async list(filters: { query?: string; mode?: TutorMode }): Promise<Tutor[]> {
    let q = supabase
      .from('tutor_profiles')
      .select(TUTOR_SELECT)
      .eq('is_active', true)
      .order('avg_rating', { ascending: false })
      .order('reviews_count', { ascending: false })
      .limit(50);
    if (filters.mode) q = q.in('mode', [filters.mode, 'both']);
    if (filters.query?.trim()) q = q.ilike('headline', `%${filters.query.trim()}%`);
    const { data, error } = await q;
    if (error) throw toAppError(error);
    return (data as any[]).map(mapTutor);
  },

  async getById(userId: string): Promise<Tutor> {
    const { data, error } = await supabase
      .from('tutor_profiles')
      .select(TUTOR_SELECT)
      .eq('user_id', userId)
      .single();
    if (error) throw toAppError(error);
    return mapTutor(data);
  },

  async myTutorProfile(): Promise<Tutor | null> {
    const userId = await requireUserId();
    const { data, error } = await supabase
      .from('tutor_profiles')
      .select(TUTOR_SELECT)
      .eq('user_id', userId)
      .maybeSingle();
    if (error) throw toAppError(error);
    return data ? mapTutor(data) : null;
  },

  async upsertTutorProfile(input: {
    headline: string;
    about?: string;
    hourlyRate: number;
    currency: 'IQD' | 'USD';
    mode: TutorMode;
    city?: string;
    isActive: boolean;
  }): Promise<void> {
    const userId = await requireUserId();
    const row = {
      user_id: userId,
      headline: input.headline.trim(),
      about: input.about?.trim() || null,
      hourly_rate: input.hourlyRate,
      currency: input.currency,
      mode: input.mode,
      city: input.city?.trim() || null,
      is_active: input.isActive,
    };
    const { error } = await supabase
      .from('tutor_profiles')
      .upsert(row, { onConflict: 'user_id' });
    if (error) throw toAppError(error);
  },

  async reviews(tutorId: string): Promise<TutorReview[]> {
    const { data, error } = await supabase
      .from('tutor_reviews')
      .select(
        'booking_id, stars, body, created_at, ' +
          'student:profiles!tutor_reviews_student_id_fkey(full_name, username)',
      )
      .eq('tutor_id', tutorId)
      .order('created_at', { ascending: false })
      .limit(30);
    if (error) throw toAppError(error);
    return (data as any[]).map((row) => ({
      bookingId: row.booking_id,
      studentName: row.student?.full_name ?? row.student?.username ?? '',
      stars: row.stars,
      body: row.body,
      createdAt: row.created_at,
    }));
  },

  async requestBooking(input: {
    tutorId: string;
    startsAt: Date;
    durationMin: number;
    note?: string;
  }): Promise<void> {
    const userId = await requireUserId();
    const { error } = await supabase.from('bookings').insert({
      tutor_id: input.tutorId,
      student_id: userId,
      starts_at: input.startsAt.toISOString(),
      duration_min: input.durationMin,
      note: input.note?.trim() || null,
    });
    if (error) throw toAppError(error);
  },

  async myBookings(): Promise<{ asStudent: Booking[]; asTutor: Booking[] }> {
    const userId = await requireUserId();
    const { data, error } = await supabase
      .from('bookings')
      .select(
        'id, tutor_id, student_id, starts_at, duration_min, note, status, ' +
          'tutor:profiles!bookings_tutor_id_fkey(full_name, username), ' +
          'student:profiles!bookings_student_id_fkey(full_name, username)',
      )
      .order('starts_at', { ascending: false })
      .limit(100);
    if (error) throw toAppError(error);
    const rows = data as any[];

    let reviewed = new Set<string>();
    const completedIds = rows.filter((r) => r.status === 'completed').map((r) => r.id);
    if (completedIds.length > 0) {
      const { data: reviews } = await supabase
        .from('tutor_reviews')
        .select('booking_id')
        .in('booking_id', completedIds);
      reviewed = new Set((reviews ?? []).map((r: { booking_id: string }) => r.booking_id));
    }

    const map = (row: any): Booking => ({
      id: row.id,
      tutorId: row.tutor_id,
      tutorName: row.tutor?.full_name ?? row.tutor?.username ?? '',
      studentId: row.student_id,
      studentName: row.student?.full_name ?? row.student?.username ?? '',
      startsAt: row.starts_at,
      durationMin: row.duration_min,
      note: row.note,
      status: row.status,
      hasReview: reviewed.has(row.id),
    });

    return {
      asStudent: rows.filter((row) => row.student_id === userId).map(map),
      asTutor: rows.filter((row) => row.tutor_id === userId).map(map),
    };
  },

  async setBookingStatus(bookingId: string, status: BookingStatus): Promise<void> {
    const { error } = await supabase.from('bookings').update({ status }).eq('id', bookingId);
    if (error) throw toAppError(error);
  },

  async reviewBooking(booking: Booking, stars: number, body?: string): Promise<void> {
    const userId = await requireUserId();
    const { error } = await supabase.from('tutor_reviews').insert({
      booking_id: booking.id,
      tutor_id: booking.tutorId,
      student_id: userId,
      stars,
      body: body?.trim() || null,
    });
    if (error) throw toAppError(error);
  },
};
