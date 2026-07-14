import type { Profile } from '../types/auth.types';

// Rows arrive untyped until `supabase gen types` runs against the live project.
export function mapProfileRow(row: any): Profile {
  return {
    id: row.id,
    username: row.username,
    fullName: row.full_name,
    avatarUrl: row.avatar_url ?? null,
    coverUrl: row.cover_url ?? null,
    bio: row.bio ?? null,
    universityId: row.university_id ?? null,
    departmentId: row.department_id ?? null,
    stage: row.stage ?? null,
    skills: row.skills ?? [],
    portfolioUrl: row.portfolio_url ?? null,
    role: row.role,
    xp: row.xp,
    level: row.level,
    streakCurrent: row.streak_current,
    streakLongest: row.streak_longest,
    followersCount: row.followers_count,
    followingCount: row.following_count,
    uploadsCount: row.uploads_count,
    isVerified: row.is_verified,
    onboardedAt: row.onboarded_at ?? null,
    createdAt: row.created_at,
  };
}
