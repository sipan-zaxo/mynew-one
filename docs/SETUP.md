# UniHub — Supabase Project Setup

One-time configuration for a fresh Supabase project (dashboard: https://supabase.com/dashboard/project/_/).

## 1. Apply schema + seed

**Option A — SQL Editor (fastest):** open *SQL Editor → New query*, paste the contents of [`supabase/combined-setup.sql`](../supabase/combined-setup.sql), Run. It applies migrations 00001–00004 and seeds universities, interests, and a bootstrap college/department structure. Idempotent — safe to re-run.

**Option B — CLI (keeps migration history):**
```bash
npx supabase login                      # opens browser
npx supabase link --project-ref rtgbtrjpbbvruphvyrgt
npx supabase db push                    # applies supabase/migrations/*
# then paste the two files in supabase/seed/ into the SQL editor (or psql -f)
```

## 2. Auth settings (Dashboard → Authentication)

| Setting | Where | Value / action |
|---|---|---|
| **Anonymous sign-ins** | Sign In / Up → Anonymous | **Enable** — required for "Continue as guest" |
| **Confirm signup email template** | Emails → Templates → Confirm signup | Replace `{{ .ConfirmationURL }}` with `{{ .Token }}` (the app verifies a 6-digit code in-app) |
| **Password reset redirect** | URL Configuration → Redirect URLs | Add `unihub://reset-password` |
| Minimum password length | Sign In / Up → Passwords | 8 |

## 3. Verify

1. `npm start`, open in Expo Go.
2. Create an account → the 6-digit code arrives by email → verify → onboarding wizard shows the seeded universities.
3. Complete onboarding (photo upload exercises the `avatars` bucket) → land on Home.
4. Settings → switch theme and language; sign out; "Continue as guest" → tabs open in guest mode.

## Later phases will add

- `resources` bucket + moderation pipeline (Phase 2)
- Edge Functions + `OPENAI_API_KEY` secret (Phase 3)
- Realtime + push credentials (Phase 4)
