# UniHub

> Everything a university student needs in one app.

Super-app for university students, launching in Iraq & the Kurdistan Region: AI study assistant (RAG over your own lecture files), smart library, notes community, Reddit-style communities, study groups, marketplace, jobs, tutoring, events, gamification, GPA calculator, and focus mode — in English, Kurdish (Sorani & Kurmanji), and Arabic with full RTL.

## Docs

The complete planning package lives in [`docs/`](docs/README.md) — product spec, architecture, database schema, API design, design system, screens, AI architecture, security, performance, and roadmap. It is the source of truth for all implementation work.

## Stack

Expo SDK 54 · TypeScript (strict) · Expo Router · React Query · Zustand · React Hook Form + Zod · Reanimated 4 · FlashList · NativeWind — Supabase (Postgres + RLS, Auth, Storage, Realtime, Edge Functions, pgvector) — Google Gemini.

## Getting started

```bash
npm install
cp .env.example .env   # fill in your Supabase project values
npm start              # Expo dev server (scan QR with Expo Go)
```

Quality gates: `npm run typecheck` · `npm run lint`

## Project layout

```
src/app/        Expo Router routes (thin — render feature screens)
src/features/   feature modules: api / components / hooks / services / store / types
src/shared/     design-system primitives, layout, hooks, utils
src/lib/        supabase, query, i18n, storage, notifications
src/theme/      design tokens, ThemeProvider
supabase/       migrations (schema source of truth), edge functions, seed
docs/           planning package
```

## Status

Phase 0 (Foundation) — themed app shell, design-system primitives (`/gallery` route), router skeleton, core DB migrations. Roadmap: [`docs/10-roadmap-monetization.md`](docs/10-roadmap-monetization.md).
