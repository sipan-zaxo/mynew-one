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
| **Password reset redirect** | URL Configuration → Redirect URLs | Add `unihub://reset-password` |
| Minimum password length | Sign In / Up → Passwords | 8 |

### Email confirmation: link vs 6-digit code

Supabase's built-in email service always sends the **default link-style template** — editing templates (and the `{{ .Token }}` code flow) requires connecting **custom SMTP** (Authentication → Emails → "Set up SMTP"). The built-in service is also rate-limited (a few emails/hour) and intended for testing only.

- **Without SMTP (default):** users tap the confirmation **link** in the email (the browser may show a blank page afterwards — verification already happened), then return to the app and log in. The verify screen offers exactly this path ("I confirmed via the link — log in").
- **With custom SMTP (recommended before launch):** use a free provider (Resend, Brevo). Once connected, edit *Emails → Confirm signup* → Source and replace `{{ .ConfirmationURL }}` with `{{ .Token }}` — the in-app 6-digit code flow then works, which is the better mobile UX.

## 3. Verify

1. `npm start`, open in Expo Go.
2. Create an account → the 6-digit code arrives by email → verify → onboarding wizard shows the seeded universities.
3. Complete onboarding (photo upload exercises the `avatars` bucket) → land on Home.
4. Settings → switch theme and language; sign out; "Continue as guest" → tabs open in guest mode.

## 4. Phase 3 — AI Assistant (Edge Functions)

The AI features require one-time steps that only the project owner can do:

```bash
# 1. Apply migrations 00007 + 00008 (paste them in the SQL Editor in order,
#    or run the full combined-setup.sql on a fresh project)

# 2. Authenticate the CLI (opens browser) and deploy the functions
npx supabase login
npx supabase functions deploy ai-chat process-document ai-generate --project-ref rtgbtrjpbbvruphvyrgt

# 3. Set the Gemini key as a function secret (never goes in the app).
#    Get one free at https://aistudio.google.com → Get API key.
npx supabase secrets set GEMINI_API_KEY=your-key-here --project-ref rtgbtrjpbbvruphvyrgt
```

Functions: `ai-chat` (streaming chat + RAG retrieval over attached documents),
`process-document` (parse/chunk/embed uploads into pgvector), `ai-generate`
(flashcard decks and MCQ quizzes via structured output).

Optional env overrides (same `secrets set` command): `AI_MODEL_CHAT` (default `gemini-2.5-flash`), `AI_EMBED_MODEL` (default `gemini-embedding-001`), `AI_FREE_DAILY_MESSAGES` (default 15), `AI_FREE_DAILY_UPLOADS` (default 2 — raise while testing), `AI_MAX_DOC_PAGES` (default 30), `AI_MAX_OUTPUT_TOKENS` (default 2048).

## 5. Phase 4 — Community, Groups, DMs, notifications

1. Paste `supabase/migrations/00009_community.sql`, then `supabase/seed/02_communities.sql`
   (starter communities) in the SQL Editor.
2. Paste `supabase/migrations/00010_groups_dms_notifications.sql`.

No Edge Functions needed — votes, counters, hot ranking and notification
fan-out are trigger-maintained in Postgres, and chat updates arrive over
Supabase Realtime (00010 adds group_messages/messages/notifications to the
`supabase_realtime` publication; RLS still applies to subscribers).

## 6. Phase 5 — Marketplace

Paste `supabase/migrations/00011_marketplace.sql` in the SQL Editor. Seller
chat reuses the DM system; favorites reuse bookmarks — all in Postgres, no
Edge Functions.

## 7. Phase 5 — Jobs, Tutoring, Events

1. Paste `supabase/migrations/00012_jobs_tutoring_events.sql` in the SQL Editor.
2. Deploy the ticket function and set its signing secret (any long random string):

```bash
npx supabase functions deploy event-tickets --project-ref rtgbtrjpbbvruphvyrgt
npx supabase secrets set EVENT_TICKET_SECRET=<long-random-string> --project-ref rtgbtrjpbbvruphvyrgt
```

Event tickets are HMAC-signed QR codes issued/verified only by this function;
the organizer scans them with the in-app camera scanner.

## Later phases will add

- Moderation pipeline + resource publish queue (flips resources.status default to 'pending')
- Voice input (needs a dev-client build — expo-speech-recognition is not in Expo Go)
- Realtime + push credentials (Phase 4)
