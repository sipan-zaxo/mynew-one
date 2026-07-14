import type { Session } from '@supabase/supabase-js';
import { create } from 'zustand';

import type { AuthStatus, Profile } from '../types/auth.types';

interface AuthState {
  status: AuthStatus;
  session: Session | null;
  profile: Profile | null;
  /** Recomputes status from the session/profile pair — single source of truth. */
  apply: (session: Session | null, profile: Profile | null) => void;
  setProfile: (profile: Profile) => void;
}

function deriveStatus(session: Session | null, profile: Profile | null): AuthStatus {
  if (!session) return 'signedOut';
  if (session.user.is_anonymous) return 'guest';
  if (!profile?.onboardedAt) return 'needsOnboarding';
  return 'signedIn';
}

export const useAuthStore = create<AuthState>((set) => ({
  status: 'loading',
  session: null,
  profile: null,
  apply: (session, profile) => set({ session, profile, status: deriveStatus(session, profile) }),
  setProfile: (profile) =>
    set((s) => ({ profile, status: deriveStatus(s.session, profile) })),
}));
