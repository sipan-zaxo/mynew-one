# UniHub — Performance Plan

> Deliverable covered: **17. Performance Optimizations**

Budgets first, techniques second. Target device: mid-range Android (e.g. Redmi Note 11, 4GB RAM) on 3G/4G — the real market baseline.

---

## 1. Performance Budgets

| Metric | Budget |
|---|---|
| Cold start → Home interactive | < 2.5s (mid-range Android) |
| Screen navigation TTI (cached) | < 500ms |
| List scroll | 60fps sustained, zero blank cells |
| JS bundle (initial) | < 3.5MB (Hermes bytecode) |
| Feed image payload | < 120KB/image (webp, sized) |
| AI first token | < 1.5s after send |
| Android APK size | < 45MB |

CI enforcement: `react-native-bundle-visualizer` diff on PR; Maestro flows record startup time on reference device farm.

## 2. Startup

- Hermes + New Architecture (Fabric) on; `expo-splash-screen` held until fonts + auth state + theme resolved (parallel `Promise.all`).
- Lazy route groups: AI, Marketplace, Jobs, Tutoring, Events stacks load on first navigation (`React.lazy` + router lazy option) — tab zone only in initial bundle.
- Fonts subset (latin + arabic ranges split, loaded per locale); Lottie files < 50KB each, precompressed.
- MMKV (not AsyncStorage) for all sync storage — 30× faster hydration of theme/session/query cache.
- No blocking network on startup: Home renders from persisted React Query cache instantly, refetches in background (stale-while-revalidate).

## 3. Lists & Rendering

- **FlashList everywhere** (feeds, chat, library, notifications): fixed `estimatedItemSize` per card type, `getItemType` for mixed feeds, memoized cells with stable props (no inline lambdas/objects in `renderItem`).
- Chat inverted FlashList + windowed pagination (50/page); reactions/typing updates isolated to leaf components via Zustand selectors so bubbles don't re-render.
- Heavy derived data (`hot feeds` merge, GPA math) in `useMemo`/worklets; zero `console.log` in production (babel strip).
- Reanimated for all animation — UI thread only; scroll-linked headers via `useAnimatedScrollHandler` (no JS-thread scroll listeners); Skia only if ever needed for charts.

## 4. Images & Media

- `expo-image` with memory+disk cache, `recyclingKey` in lists, BlurHash placeholders (hash stored on upload in DB rows) → zero layout shift, beautiful loading.
- Upload path: client resizes (max 1600px) + compresses to WebP q=0.8 before upload (`expo-image-manipulator`) — a 4MB camera photo becomes ~150KB.
- Supabase image transformations (`?width=400&quality=75`) — request exactly the rendered size per breakpoint; thumbnail vs detail variants.
- Video: max 3min, compressed client-side; poster frame extracted at upload; list previews never autoplay on cellular (setting).

## 5. Network & Data

- Keyset pagination everywhere (indexes in DB doc) — page 50 costs the same at row 5M.
- Select only needed columns per repository query (no `select('*')` in list queries); nested selects for card data in one round-trip (`posts, author:profiles(username,avatar_url,level)`).
- Denormalized counters (trigger-maintained) — feeds never run COUNT aggregates.
- React Query: `staleTime` per entity class (feed 60s, resource detail 5min, universities 24h); persisted cache (MMKV) with 24h `gcTime`; prefetch on intent (press-in on card prefetches detail).
- Realtime discipline: ≤3 channels, subscribe on focus only; notifications use one persistent user channel.
- Batched writes: focus-session heartbeats buffered locally, single write on completion.

## 6. Offline

- Persisted query cache renders every previously-seen screen instantly offline (banner: "You're offline — showing saved content").
- Mutation queue (like/bookmark/vote/follow) in MMKV, flushed on reconnect with idempotent upserts.
- Downloads: resource files in `expo-file-system` + local index table; "Downloads" shelf works in airplane mode.
- GPA + Focus + downloaded decks: 100% offline-capable; sync is additive.

## 7. Backend

- Indexes matched to every hot query (see DB doc §3); `explain analyze` gate in migration review for new query shapes.
- pg_cron precomputes ranking scores (hot/trending) — feed queries are pure index scans, no runtime scoring.
- Materialized weekly leaderboards — leaderboard screen is a single indexed read.
- Edge Functions: regional deployment nearest to Iraq (Frankfurt `eu-central-1`), shared connection via Supavisor pooling, cold-start minimized (no heavy imports; pdf parsing lazy-imported only in process-upload).
- Storage on CDN (Supabase CDN default) — public buckets get edge caching; `cache-control: max-age=31536000, immutable` on content-addressed paths.

## 8. Monitoring

- Sentry: crash-free rate (target ≥ 99.5%), slow-transaction traces, ANR tracking.
- PostHog: screen TTI custom events, API latency histograms, funnel drop-offs.
- Supabase observability: slow query log review weekly; `pg_stat_statements` dashboard.
- Perf regression ritual: Maestro startup-time trace on every release candidate vs previous release.
