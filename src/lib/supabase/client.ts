import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient } from '@supabase/supabase-js';

const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL;
// New-format publishable key (sb_publishable_…) — safe to ship in the bundle by design.
const supabaseKey = process.env.EXPO_PUBLIC_SUPABASE_KEY;

if (!supabaseUrl || !supabaseKey) {
  // Fail loudly in dev — a missing env file otherwise surfaces as confusing auth errors.
  console.warn(
    '[supabase] EXPO_PUBLIC_SUPABASE_URL / EXPO_PUBLIC_SUPABASE_KEY not set. ' +
      'Copy .env.example to .env and fill in your project values.',
  );
}

// Static export (expo-router SSG) constructs this module in Node, where the
// client must not touch session storage — window/localStorage don't exist there.
// React Native always defines `window`, so this only flips during static render.
const isStaticRender = typeof window === 'undefined';

/**
 * Single Supabase client. Repositories are the only modules allowed to import
 * this (enforced by lint rule once boundaries land) — UI and hooks never touch it.
 */
export const supabase = createClient(supabaseUrl ?? 'http://localhost:54321', supabaseKey ?? 'anon', {
  auth: {
    storage: isStaticRender ? undefined : AsyncStorage,
    autoRefreshToken: !isStaticRender,
    persistSession: !isStaticRender,
    detectSessionInUrl: false,
  },
});
