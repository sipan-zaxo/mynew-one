# UniHub — Security Plan

> Deliverable covered: **16. Security Plan**

Defense-in-depth across five layers: client → transport → API → database → operations.

---

## 1. Authentication & Session

- Supabase Auth: email+password (min 8 chars, zxcvbn strength meter, breached-password rejection via HaveIBeenPwned k-anonymity check in Edge Fn), Google & Apple OAuth (native flows via `expo-auth-session` + ID-token exchange), anonymous sign-in for guests.
- Email verification required before any write action (enforced by `email_confirmed_at` check in write policies for sensitive tables + Edge Functions).
- Tokens: access JWT 1h, refresh rotation ON, stored in **SecureStore** (Keychain/Keystore) — never AsyncStorage/MMKV.
- Session revocation on password change; "sign out all devices" in settings.
- Rate limits on auth endpoints (Supabase built-in) + CAPTCHA (Turnstile) after 3 failed logins.
- Account deletion: full flow (anonymize UGC → purge storage → delete auth user) via `/delete-account`, 14-day grace undo.

## 2. Authorization

- **RLS on 100% of tables** (see DB doc patterns A–F). CI check: migration test asserting `rowsecurity = true` for every public table.
- Privilege tiers: `student → tutor → organizer → moderator → admin` on `profiles.role`; role changes only via service role; admin actions logged to `audit_log` table.
- Service-role key exists **only** in Edge Function secrets. Anon key ships in the app (safe by design — RLS is the boundary).
- Server-authoritative invariants (never trusted from client): XP/levels/streaks, resource publish status, ticket signing/check-in, application status, counters, AI quotas.
- Guest (anonymous) sessions: Edge Functions reject writes when `user.is_anonymous`; RLS blocks rows without onboarded profiles where relevant.

## 3. Input & Content Safety

- Zod validation at every boundary: forms (client) **and** Edge Function payloads (server re-validation, never trust the app).
- SQLi: no dynamic SQL; PostgREST parameterization + typed RPC only.
- XSS-equivalent: markdown rendered with an allowlist renderer (no raw HTML), links sanitized (`https?:` only), deep-link params validated against Zod route schemas.
- File uploads: MIME + magic-byte sniffing in `process-upload`, size caps per bucket, images re-encoded to WebP (strips EXIF/GPS + kills polyglot payloads), PDFs parsed in sandboxed function.
- UGC moderation pipeline: Gemini-based moderation on posts/comments/AI inputs + keyword lists (KU/AR/EN) → auto-remove or `pending_review`; user reports → moderator queue; 3 upheld reports = auto-hide + review; repeat offenders → shadow-limit then ban table check in RLS.
- Blocking is bidirectional and enforced in RLS (profiles, DMs) — not just client-side filtering.

## 4. Privacy & Data Protection

- PII minimization: no phone required at launch; city-level location only, never GPS coordinates on listings.
- Privacy controls: profile visibility (public/university/private), DM permissions, leaderboard opt-out — all enforced in RLS, not UI.
- Private buckets + short-lived signed URLs (resources 1h, resumes 15min); resume visible to a job's poster only while an application exists.
- QR tickets: HMAC-SHA256 signed payload (`eventId:userId:nonce`), verified server-side; no PII in the QR.
- Data export (GDPR-style) + delete account in Settings.
- Analytics: PostHog with anonymized IDs, no message/content bodies in events; Sentry scrubs auth headers & PII fields.
- Kids/age: 16+ in terms; report-abuse contact in-app.

## 5. Client Hardening

- Secrets audit: only `EXPO_PUBLIC_*` non-secrets in the bundle (CI grep gate fails the build if `sk-`, `service_role`, etc. appear).
- Certificate pinning not used (breaks with Supabase LB rotation) — instead TLS-only + HSTS on custom domain.
- Screenshot-sensitive screens (ticket QR) use bright-mode only; no `FLAG_SECURE` (hurts UX, low threat).
- Jailbreak/root: no hard block (false positives), but flagged in analytics.
- OTA updates signed by EAS; runtime version policy prevents mismatched native/JS.

## 6. Edge Function & Infrastructure

- Per-user rate limiting (Upstash Redis or `rate_limits` table): ai-chat 20/min, uploads 10/hr, reports 20/day, DMs 60/min burst.
- Idempotency keys on mutation functions (grant-xp, register-event) — retry-safe.
- CORS locked to app origins; webhook endpoints verify Supabase webhook signature.
- Secrets rotation runbook (Gemini, HMAC ticket key — versioned `kid` in payload for rotation).
- Backups: Supabase PITR (7 days) + weekly logical dump to separate storage; restore drill each quarter.
- Dependency hygiene: Renovate + `npm audit` CI gate; lockfile committed; Edge Functions pin Deno std versions.

## 7. Threat Model Summary (top risks → mitigations)

| Threat | Mitigation |
|---|---|
| Scraping student data | RLS visibility rules, rate limits, no public user enumeration endpoint |
| XP/leaderboard cheating | server-only XP writes, action validation, daily caps, anomaly cron |
| Marketplace scams | report flow, seller history surface, no in-app payment at launch (no payment fraud surface), safety tips interstitial on first chat |
| AI quota abuse / key theft | key server-side only, quotas atomic, per-IP + per-user limits |
| Fake tickets | HMAC signing + server verify + single check-in constraint |
| Harassment | blocks in RLS, DM permission settings, moderation queue, message reports |
| Stolen device | SecureStore tokens, sign-out-all, no password display anywhere |
