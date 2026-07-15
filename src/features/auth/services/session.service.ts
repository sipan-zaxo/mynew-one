import type { Session } from '@supabase/supabase-js';

import { supabase } from '@/lib/supabase/client';

import { profileRepository } from '../api/profile.repository';
import { useAuthStore } from '../store/auth.store';

async function resolve(session: Session | null) {
  if (!session || session.user.is_anonymous) {
    useAuthStore.getState().apply(session, null);
    return;
  }
  try {
    const profile = await profileRepository.getMe();
    useAuthStore.getState().apply(session, profile);
  } catch (error) {
    // Profile fetch failure (offline boot) — keep the session, retry on next event.
    // A profile==null with a live session routes to onboarding, so a persistent
    // failure here (e.g. an RLS bug) masquerades as an onboarding loop: log it.
    if (__DEV__) console.warn('[session] profile fetch failed:', error);
    useAuthStore.getState().apply(session, null);
  }
}

/**
 * Boots the auth state machine: hydrates the persisted session, then follows
 * every auth event. Called once from the root layout.
 */
export function initSession(): () => void {
  supabase.auth.getSession().then(({ data }) => resolve(data.session));

  const { data: subscription } = supabase.auth.onAuthStateChange((event, session) => {
    if (event === 'SIGNED_OUT') {
      useAuthStore.getState().apply(null, null);
      return;
    }
    if (event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED' || event === 'USER_UPDATED') {
      void resolve(session);
    }
  });

  return () => subscription.subscription.unsubscribe();
}
