/** Domain model — camelCase, mapped from DB rows in the repository layer. */
export interface Profile {
  id: string;
  username: string;
  fullName: string;
  avatarUrl: string | null;
  coverUrl: string | null;
  bio: string | null;
  universityId: string | null;
  departmentId: string | null;
  stage: number | null;
  skills: string[];
  portfolioUrl: string | null;
  role: 'student' | 'tutor' | 'organizer' | 'moderator' | 'admin';
  xp: number;
  level: number;
  streakCurrent: number;
  streakLongest: number;
  followersCount: number;
  followingCount: number;
  uploadsCount: number;
  isVerified: boolean;
  onboardedAt: string | null;
  createdAt: string;
}

export type AuthStatus =
  | 'loading' // resolving persisted session on boot
  | 'signedOut'
  | 'guest' // anonymous session
  | 'needsOnboarding' // signed in, profile.onboardedAt is null
  | 'signedIn';

export interface CompleteOnboardingInput {
  universityId: string;
  departmentId: string;
  stage: number;
  interestIds: number[];
  avatarUrl?: string;
}
