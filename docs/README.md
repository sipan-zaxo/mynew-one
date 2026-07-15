# UniHub — Planning Package

*"Everything a university student needs in one app."*

Complete pre-implementation planning for UniHub. **No code is written until this package is approved.**

## Deliverables Index

| # | Deliverable | Document |
|---|---|---|
| 1 | Product specification | [01-product-spec.md](01-product-spec.md) |
| 2 | User flows | [01-product-spec.md §6](01-product-spec.md) |
| 3 | App architecture | [02-architecture.md](02-architecture.md) |
| 4 | Folder structure | [02-architecture.md §2](02-architecture.md) |
| 5 | Database schema (tables, relations, indexes, RLS, buckets) | [03-database-schema.md](03-database-schema.md) |
| 6 | API design (repositories, Edge Functions, realtime) | [04-api-design.md](04-api-design.md) |
| 7 | Component library | [05-design-system.md §5](05-design-system.md) |
| 8 | Design system | [05-design-system.md](05-design-system.md) |
| 9 | Color palette | [05-design-system.md §1](05-design-system.md) |
| 10 | Typography | [05-design-system.md §2](05-design-system.md) |
| 11 | Icon system | [05-design-system.md §4](05-design-system.md) |
| 12 | Screen list (74 screens) | [06-screens-navigation.md](06-screens-navigation.md) |
| 13 | Navigation map | [06-screens-navigation.md §3](06-screens-navigation.md) |
| 14 | State management | [02-architecture.md §3](02-architecture.md) |
| 15 | AI architecture (RAG, embeddings, vector search) | [07-ai-architecture.md](07-ai-architecture.md) |
| 16 | Security plan | [08-security.md](08-security.md) |
| 17 | Performance optimizations | [09-performance.md](09-performance.md) |
| 18 | Monetization strategy | [10-roadmap-monetization.md §1](10-roadmap-monetization.md) |
| 19 | Development roadmap (8 phases, ~20 weeks) | [10-roadmap-monetization.md §2](10-roadmap-monetization.md) |
| 20 | Future roadmap (4 quarters) | [10-roadmap-monetization.md §3](10-roadmap-monetization.md) |

## Key Decisions at a Glance

- **Stack:** Expo (latest SDK, New Architecture) · TypeScript strict · Expo Router · React Query + Zustand + RHF/Zod · Reanimated 3 · FlashList · NativeWind — Supabase (Postgres/RLS, Auth, Storage, Realtime, Edge Functions, pgvector) — Google Gemini (gemini-2.5-flash default, structured JSON output, gemini-embedding-001).
- **Architecture:** feature-first Clean Architecture; repositories are the only data access; Edge Functions own every server-authoritative invariant (XP, quotas, moderation, tickets).
- **Identity:** "UniHub Purple" `#6C63FF`, Inter + Rabar/Noto (RTL first-class), Lucide icons, glassmorphism in exactly 4 places, motion token system.
- **Localization:** EN, Kurdish Sorani, Kurdish Kurmanji, Arabic from day 1 — full RTL.
- **Monetization:** UniHub Plus subscription (AI power tier) + marketplace promotion + employer postings; no ad networks, no paywalled community content.
- **Launch target:** Iraq & Kurdistan Region, 3 pilot universities, ~20-week build across 8 phases.
