# UniHub — Agent Guide

Super-app for university students (Iraq & Kurdistan launch). Full planning package in `docs/` — **read the relevant doc before building a feature**; they are the source of truth for schema, design tokens, screens, and phase order.

This project uses Expo SDK 57 — consult the versioned docs at https://docs.expo.dev/versions/v57.0.0/ for API details rather than older knowledge.

## Commands

- `npm run typecheck` — TypeScript (strict). Must pass before commit.
- `npm run lint` — ESLint (expo config + react-compiler rules).
- `npm start` — Expo dev server (Expo Go compatible for now).

## Architecture (docs/02-architecture.md)

- Routes in `src/app/` are **thin** — they render screens from `src/features/*`. No logic in route files.
- Layers: UI components → hooks (React Query/Zustand) → repositories (`features/*/api`) → `lib/supabase`. UI never imports `lib/supabase` directly; hooks never contain query-builder calls.
- Server state = React Query (keys from `lib/query/keys.ts` factory only). Client state = small Zustand stores. Forms = React Hook Form + Zod.
- Repositories return camelCase domain types, never raw DB rows.
- Anything server-authoritative (XP, quotas, moderation, publish status, tickets) goes through Supabase Edge Functions — never trust the client.

## Design system (docs/05-design-system.md)

- All styling flows from `src/theme/tokens.ts` via `useTheme()`. Never hard-code colors/spacing/radii in features.
- Primitives live in `src/shared/components/ui` — extend that library rather than one-off styling. Preview everything in the `/gallery` dev route.
- Every list screen needs skeleton, empty, and error states. Every pressable uses `PressableScale` (or a primitive built on it).
- Dark mode + RTL are first-class: test both before considering UI work done. Dark elevation = border, not shadow.

## Database (docs/03-database-schema.md)

- Schema changes only via new numbered files in `supabase/migrations/` — never edit an applied migration.
- Every new table: RLS enabled + policies in the same migration (patterns A–F in the doc), indexes for its hot queries, counter triggers instead of runtime COUNTs.

## Conventions

- i18n: all user-facing strings through `t()` with keys in all four locales (`en`, `ckb`, `kmr`, `ar`).
- Path alias `@/*` → `src/*`.
- Secrets: only `EXPO_PUBLIC_*` vars may appear in client code; CI fails on `sk-`/`service_role` patterns in `src/`.
- Reanimated shared-value writes trip `react-hooks/immutability` — keep them in event handlers/effects with a targeted eslint-disable comment.
