# UniHub — Monetization, Development Roadmap & Future Roadmap

> Deliverables covered: **18. Monetization Strategy**, **19. Development Roadmap**, **20. Future Roadmap**

---

## 1. Monetization Strategy

**Philosophy:** students are price-sensitive; the free tier must be genuinely great (growth engine), monetization comes from *power features* and the *ecosystem around students*, never from paywalling community content.

### Revenue streams (in order of activation)

**1. UniHub Plus (subscription)** — the core engine. ~$2.99/mo or $19.99/yr (regional pricing; also prepaid cards/scratch codes sold via campus reps — critical where card penetration is low).

| | Free | Plus |
|---|---|---|
| AI messages/day | 15 | 200 |
| AI model | gemini-2.5-flash | gemini-2.5-pro on demand |
| Doc uploads/day | 2 (≤30 pages) | 20 (≤150 pages) |
| Mock exam generator | 1/week | Unlimited |
| Streak freezes | earn via XP | 2 free/month |
| Profile flair + badge | — | ✅ |
| Offline deck limit | 3 | Unlimited |

**2. Marketplace promotion** — "Feature my listing" (top of category, highlighted card) $0.99–1.99/7 days. Zero marginal cost, natural demand.

**3. Employer job postings** — free for the first 6 months (build supply), then featured postings + employer dashboard subscriptions ($29–99/posting tier). Universities/companies pay, not students.

**4. Tutoring commission** — Phase 2+, once in-app payments exist: 10–15% booking fee. Until then, tutoring is free to list (drives supply + engagement).

**5. Event ticketing** — free events free forever; paid events 5% + fee when payments land.

**6. Sponsored placements** — strictly-labeled university/telecom/bookstore sponsorships in feed (max 1/10 posts) and event featuring. No programmatic ads — they'd destroy the premium feel.

**Explicit non-goals:** no ads network SDKs, no selling data, no paywalling notes/library, no coins-for-content casino mechanics.

**Unit economics sanity check:** AI cost/free user ≈ $0.10–0.15/mo (usage-curve realistic) → 1 Plus subscriber funds ~20 free users. Break-even at ~5% conversion, which streak+quota mechanics are designed to reach.

---

## 2. Development Roadmap (to launch)

Team assumption: this repo + Claude Code as the build engine; phases are sequential PR milestones, each ending in a working, testable app.

### Phase 0 — Foundation (Week 1–2)
Expo project init (SDK latest, TS strict, New Architecture) · NativeWind + theme tokens + dark/light · design-system primitives (Button, Text, Card, Input, Skeleton, Sheet, Toast…) + Gallery screen · Expo Router skeleton (all zones, placeholder screens) · Supabase project, initial migrations (geo/academic/profiles), generated types · i18n scaffold (EN/CKB/KMR/AR + RTL) · CI (typecheck, lint, test) + EAS profiles.
**Exit:** app boots to themed tab shell in both themes & RTL; DB core live.

### Phase 1 — Identity (Week 3–4)
Auth screens + flows (email, Google, Apple, guest, verify, reset) · onboarding wizard + seed data (universities/departments for Iraq & KRI) · profile view/edit · settings hub (appearance, language) · push token registration.
**Exit:** a real student can sign up, onboard, and land on a personalized (if empty) Home.

### Phase 2 — Content Core: Library + Notes (Week 5–7)
Resources schema live + storage buckets + process-upload fn · upload wizard, library browse/search/filters, resource detail (preview, rate, comment, bookmark, download) · notes community layer (likes, trending, contributors) · offline downloads shelf · moderation queue basics.
**Exit:** the app is already useful — students share and find department materials.

### Phase 3 — AI Assistant (Week 8–10)
ai-chat SSE fn + streaming chat UI · document upload → RAG pipeline (chunk/embed/retrieve/citations) · generate: summary, flashcards (+deck review with SM-2), MCQ, exam player · translate/rewrite/code/math modes · voice in/out · history, quotas, usage metering.
**Exit:** the headline feature is real and grounded in students' own files.

### Phase 4 — Social: Community + Groups + DMs (Week 11–13)
Communities + feeds (hot ranking cron) + post types incl. polls & questions · comments/votes/accepted answers · follow system + Following feed · study groups with realtime chat, files, announcements, events · DM system · notifications center + push fan-out.
**Exit:** retention loops online; app feels alive.

### Phase 5 — Life Layer: Marketplace + Jobs + Tutoring + Events (Week 14–16)
Marketplace CRUD + chat-with-seller + favorites + moderation · jobs + companies + apply-with-resume · tutoring profiles/availability/booking/reviews · events + QR tickets + organizer scanner.
**Exit:** full super-app surface complete.

### Phase 6 — Gamification + Tools + Polish (Week 17–18)
XP engine (grant-xp fn + caps) · levels, achievements, streaks + freezes, daily goals, leaderboards · GPA calculator (offline + sync) · Focus mode (timer, sounds, stats) · empty states, success animations, haptics pass, accessibility audit, RTL audit, performance pass vs budgets.
**Exit:** the "$100M startup" feel is actually there.

### Phase 7 — Hardening & Launch (Week 19–20)
Security review vs plan (RLS test suite, pen-test checklist) · Maestro E2E suite green · beta (TestFlight + Play internal, 3 pilot universities) · crash/feedback triage · store assets, privacy labels · production launch + monitoring dashboards.

**Definition of Done (every phase):** typecheck+lint+tests green · dark/light + RTL verified · skeleton/empty/error states present · no client-trusted invariants · docs updated.

---

## 3. Future Roadmap (post-launch)

**Quarter 1 after launch — Deepen**
- Employer dashboard (post jobs, review applications) · in-app payments pilot (FIB / FastPay / ZainCash — local rails first, Stripe for intl) · tutoring commission + escrow · resource collections & study playlists · community moderation tools v2 (mod queue app-side).

**Quarter 2 — Expand surface**
- In-app video sessions for tutoring (LiveKit) · class timetable + attendance tracker with lecture-linked notes · AI: past-exam-aware "predicted questions", handwriting OCR for Kurdish · lecturer/verified-educator accounts · university admin portal (official announcements, event verification).

**Quarter 3 — Expand geography**
- Country packs: Jordan, Lebanon, Egypt (new locales, grade scales, university seeds — architecture already multi-country) · Web companion (Expo Router web target for library + community read/write) · campus ambassador program tooling (referral codes, rep dashboards).

**Quarter 4 — Platform**
- Public API + integrations (Moodle/LMS import) · AI study groups (shared decks, group quizzes, tournaments) · scholarship & housing verticals · alumni layer (mentorship matching, referrals into jobs module) · desktop-class tablet layout.

**Continuous:** model upgrades via env config · seasonal events (exam-season campaigns, Ramadan streak accommodations) · A/B testing framework for retention loops.
