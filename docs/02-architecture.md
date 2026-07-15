# UniHub — App Architecture, Folder Structure & State Management

> Deliverables covered: **3. App Architecture**, **4. Folder Structure**, **14. State Management**

---

## 1. Architecture Overview

Clean Architecture adapted pragmatically for React Native — strict layering where it pays off (data access, domain logic), zero ceremony where it doesn't (UI).

```
┌────────────────────────────────────────────────────────────┐
│  PRESENTATION   app/ routes · features/*/components ·      │
│                 features/*/hooks (React Query + Zustand)   │
├────────────────────────────────────────────────────────────┤
│  DOMAIN         features/*/types · features/*/services     │
│                 (pure business logic, validation, mappers) │
├────────────────────────────────────────────────────────────┤
│  DATA           features/*/api (repositories)              │
│                 lib/supabase · lib/ai · lib/storage        │
├────────────────────────────────────────────────────────────┤
│  BACKEND        Supabase: Postgres + RLS · Auth · Storage  │
│                 Realtime · Edge Functions (Deno)           │
└────────────────────────────────────────────────────────────┘
```

**Rules (enforced by ESLint import boundaries):**
1. UI components never import `lib/supabase` directly — only hooks.
2. Hooks never contain SQL/query-builder calls — only repositories do.
3. Repositories return **domain types**, never raw Supabase rows (mappers convert `snake_case` DB rows → `camelCase` domain models).
4. Features may import from `shared/` and `lib/`, never from other features' internals — cross-feature access goes through the feature's `index.ts` public API.
5. Edge Functions own every operation that must not trust the client: XP grants, AI calls, moderation, QR signing, embeddings.

### Repository Pattern

```ts
// features/library/api/resource.repository.ts
export interface ResourceRepository {
  search(filters: ResourceFilters, cursor?: Cursor): Promise<Page<Resource>>;
  getById(id: string): Promise<ResourceDetail>;
  create(input: CreateResourceInput): Promise<Resource>;
  toggleBookmark(id: string): Promise<void>;
  rate(id: string, stars: number): Promise<void>;
}
export const resourceRepository: ResourceRepository = { /* supabase impl */ };
```

Interfaces make repositories mockable in tests and swappable (e.g., an offline-first decorator later).

### Service Layer

Services hold logic that spans repositories or encodes business rules, e.g. `gpaService.calculate(courses, scale)`, `streakService.qualifiesToday(actions)`, `uploadService.processResource(file, meta)` (compress → upload → create row → enqueue embedding). Pure where possible → unit-testable.

### Error Handling Strategy

- Single `AppError` taxonomy: `NetworkError | AuthError | ValidationError | NotFoundError | RateLimitError | ServerError`, each with a localized user message key.
- Repositories catch Supabase/fetch errors → throw typed `AppError`.
- React Query `onError` → global toast for mutations; error boundaries + retry UI for queries.
- Root `ErrorBoundary` per navigator with "Something went wrong" screen + Sentry report.
- Sentry (`sentry-expo`) for crashes + breadcrumbs; no PII in logs.

### Offline Support

- **React Query + `@tanstack/query-persist-client` (MMKV persister):** feeds, library lists, notes, profile render instantly from cache; `staleTime` tuned per resource.
- **Mutation queue:** likes, bookmarks, votes are optimistic; queued in MMKV when offline, flushed on reconnect (`onlineManager` wired to NetInfo).
- **Fully offline modules:** GPA calculator, Focus mode, downloaded resources (files in `expo-file-system` + local index).
- **Conflict policy:** last-write-wins for user-owned scalar data; server-authoritative for counters/XP.

## 2. Folder Structure (feature-first)

```
unihub/
├── app/                          # Expo Router — routes ONLY (thin files that render feature screens)
│   ├── _layout.tsx               # Root: providers, theme, auth gate, fonts, splash
│   ├── (auth)/
│   │   ├── _layout.tsx           # Auth stack (redirect if signed in)
│   │   ├── welcome.tsx  login.tsx  register.tsx  forgot-password.tsx  verify-email.tsx
│   ├── (onboarding)/
│   │   ├── _layout.tsx  university.tsx  department.tsx  interests.tsx  photo.tsx
│   ├── (tabs)/
│   │   ├── _layout.tsx           # Bottom tab bar (custom, animated)
│   │   ├── index.tsx             # Home dashboard
│   │   ├── community.tsx  library.tsx  chat.tsx  profile.tsx
│   ├── ai/            _layout.tsx  index.tsx  [conversationId].tsx  history.tsx
│   ├── library/       [resourceId].tsx  upload.tsx  search.tsx
│   ├── community/     [postId].tsx  create-post.tsx  c/[communityId].tsx  u/[username].tsx
│   ├── groups/        index.tsx  [groupId]/(chat|files|events|members).tsx  create.tsx
│   ├── marketplace/   index.tsx  [listingId].tsx  create.tsx  favorites.tsx  seller/[id].tsx
│   ├── jobs/          index.tsx  [jobId].tsx  company/[id].tsx  applications.tsx
│   ├── tutoring/      index.tsx  [tutorId].tsx  book/[tutorId].tsx  become-tutor.tsx
│   ├── events/        index.tsx  [eventId].tsx  ticket/[registrationId].tsx  scan.tsx
│   ├── tools/         gpa.tsx  focus.tsx
│   ├── messages/      index.tsx  [conversationId].tsx
│   ├── notifications.tsx  leaderboard.tsx  achievements.tsx
│   └── settings/      index.tsx  appearance.tsx  language.tsx  notifications.tsx
│                      privacy.tsx  blocked.tsx  support.tsx  about.tsx
│
├── src/
│   ├── features/                 # ← all real code lives here, one folder per module
│   │   ├── auth/
│   │   │   ├── api/              # auth.repository.ts, profile.repository.ts
│   │   │   ├── components/       # AuthForm, SocialButtons, OtpInput…
│   │   │   ├── hooks/            # useSignIn, useSignUp, useSession, useGuestGate
│   │   │   ├── services/         # session.service.ts, onboarding.service.ts
│   │   │   ├── store/            # auth.store.ts (Zustand)
│   │   │   ├── types/            # user.types.ts
│   │   │   └── index.ts          # public API of the feature
│   │   ├── home/  ai/  library/  notes/  community/  groups/  marketplace/
│   │   ├── jobs/  tutoring/  events/  profile/  gamification/  gpa/
│   │   ├── focus/  notifications/  messages/  settings/  search/
│   │   │   └── (same internal shape: api/ components/ hooks/ services/ store/ types/)
│   │
│   ├── shared/
│   │   ├── components/
│   │   │   ├── ui/               # Design system primitives: Button, Card, Text, Input,
│   │   │   │                     # Avatar, Badge, Chip, Sheet, Toast, Skeleton, EmptyState…
│   │   │   ├── layout/           # Screen, CollapsibleHeader, TabBar, FAB, KeyboardAware
│   │   │   └── feedback/         # ErrorView, LoadingView, SuccessAnimation, ConfettiView
│   │   ├── hooks/                # useDebounce, useTheme, useHaptics, useRefresh,
│   │   │                         # useInfiniteList, useImagePicker, useNetInfo…
│   │   ├── utils/                # date.ts, number.ts, cn.ts, validation/ (zod schemas),
│   │   │                         # formatters.ts, deeplink.ts
│   │   └── constants/            # routes.ts, config.ts, limits.ts
│   │
│   ├── lib/                      # infrastructure singletons
│   │   ├── supabase/             # client.ts, storage.ts, realtime.ts, types.gen.ts (CLI-generated)
│   │   ├── ai/                   # ai.client.ts (calls Edge Functions), stream.ts (SSE parser)
│   │   ├── query/                # queryClient.ts, persister.ts, keys.ts (query-key factory)
│   │   ├── i18n/                 # i18n.ts, locales/{en,ckb,kmr,ar}.json, rtl.ts
│   │   ├── notifications/        # push.ts (token registration), handlers.ts
│   │   ├── storage/              # mmkv.ts, secureStore.ts, fileCache.ts
│   │   └── analytics/            # analytics.ts (PostHog), sentry.ts
│   │
│   └── theme/                    # tokens.ts, colors.ts, typography.ts, spacing.ts,
│                                 # animations.ts, tailwind bridge
│
├── supabase/
│   ├── migrations/               # numbered SQL migrations (source of truth for schema)
│   ├── functions/                # Edge Functions (Deno):
│   │   ├── ai-chat/  ai-generate/  embed-document/  process-upload/
│   │   ├── grant-xp/  moderate-content/  sign-ticket/  verify-ticket/
│   │   ├── send-push/  streak-cron/  digest-cron/  leaderboard-cron/
│   │   └── _shared/              # cors.ts, auth.ts, gemini.ts, rateLimit.ts
│   └── seed/                     # universities.sql, departments.sql, achievements.sql…
│
├── assets/                       # fonts/ icons/ lottie/ sounds/ images/
├── tailwind.config.ts  app.config.ts  babel.config.js  metro.config.js
├── .env.example  eslint.config.js  tsconfig.json
└── docs/                         # these planning documents
```

**Route files stay thin** — `app/(tabs)/index.tsx` is ~5 lines rendering `<HomeScreen />` from `features/home`. All logic, styling, and state live in `src/features/*`.

## 3. State Management

Three kinds of state, three tools — never mixed:

| State kind | Tool | Examples |
|---|---|---|
| **Server state** | React Query | feeds, resources, profiles, jobs, chat history — anything from Postgres |
| **Client/app state** | Zustand (small, per-domain stores) | session, theme, focus timer, upload queue, draft post |
| **Form state** | React Hook Form + Zod resolvers | every form; schemas shared with Edge Function validation |

### React Query conventions

```ts
// lib/query/keys.ts — single query-key factory (no string literals anywhere else)
export const qk = {
  resources: {
    all: ['resources'] as const,
    list: (f: ResourceFilters) => ['resources', 'list', f] as const,
    detail: (id: string) => ['resources', 'detail', id] as const,
  },
  feed: (scope: FeedScope) => ['feed', scope] as const,
  // …per feature
};
```

- **Lists:** `useInfiniteQuery` + cursor pagination (keyset, never OFFSET) + FlashList.
- **Optimistic updates** for like/bookmark/vote/follow with rollback `onError`.
- **Realtime bridging:** Supabase Realtime events call `queryClient.setQueryData` / `invalidateQueries` (chat messages append directly; feed counts invalidate).
- Defaults: `staleTime: 60s`, `gcTime: 24h` (persisted), `retry: 2` (queries) / `0` (mutations), refetch on focus + reconnect.

### Zustand stores (each < 100 lines)

```ts
authStore      // session, profile snapshot, isGuest — hydrated from Supabase auth listener
themeStore     // scheme (system/light/dark), accent — persisted to MMKV
focusStore     // timer phase, remaining, subject, sound — survives navigation
draftStore     // post/listing drafts — persisted (never lose a draft)
uploadStore    // background upload queue with progress
uiStore        // active toast, sheet stack, tab-bar visibility
```

Persistence via `zustand/middleware` `persist` + MMKV adapter. No global "god store"; selectors everywhere to prevent re-renders.

### Session flow

```
supabase.auth.onAuthStateChange
  → authStore.setSession()
  → root layout redirects: no session → (auth) · session+no profile row → (onboarding) · else → (tabs)
Guest mode: authStore.isGuest = true, session = anonymous sign-in (Supabase anonymous auth)
  → useGuestGate() hook wraps every write action → opens "Create account" sheet
```

## 4. Cross-Cutting Concerns

- **Deep linking:** `unihub://` + universal links `https://unihub.app/*` mapped 1:1 to Expo Router paths (post, listing, profile, event ticket, reset-password).
- **Env/config:** `app.config.ts` reads `.env` (`EXPO_PUBLIC_SUPABASE_URL`, `EXPO_PUBLIC_SUPABASE_ANON_KEY`, `EXPO_PUBLIC_POSTHOG_KEY`); secrets (Gemini key, service role) exist **only** in Edge Function env — never shipped in the app bundle.
- **Type safety end-to-end:** `supabase gen types typescript` → `lib/supabase/types.gen.ts`; Zod schemas at every boundary (forms, Edge Function payloads, deep-link params).
- **Testing:** Vitest for services/utils/mappers · React Native Testing Library for critical components · Maestro E2E flows (auth, post, AI chat happy paths) in CI.
- **CI/CD:** EAS Build + EAS Update (OTA for JS-only changes), GitHub Actions: typecheck → lint → unit tests → preview build on PR; `supabase db push` gated by migration review.
