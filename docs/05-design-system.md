# UniHub — Design System

> Deliverables covered: **7. Component Library**, **8. Design System**, **9. Color Palette**, **10. Typography**, **11. Icon System**

Identity in one line: **"Notion's calm × Duolingo's warmth × Linear's precision"** — a focused, confident interface with one signature color, generous whitespace, deep rounded corners, and motion that rewards.

---

## 1. Color Palette

Signature hue: **Indigo-violet** ("UniHub Purple") — studious, premium, distinct from Facebook blue and WhatsApp green that dominate the region. Full semantic-token system; components never reference raw hex.

### Brand scale

| Token | Hex | Use |
|---|---|---|
| `primary.50` | `#F0EFFE` | tinted backgrounds, selected states |
| `primary.100` | `#E2E0FD` | chips, badges bg |
| `primary.300` | `#A5A0F8` | disabled primary, dark-mode borders |
| `primary.500` | `#6C63FF` | **brand core** — buttons, links, active tab |
| `primary.600` | `#5A50E8` | pressed state |
| `primary.700` | `#483FC4` | high-contrast text-on-tint |
| `primary.900` | `#2A2478` | deep accents |

Signature gradient (heroes, streak card, level-up, FAB): `linear(135°, #6C63FF → #8B7CF8 → #A78BFA)`.

### Functional colors

| Role | Light | Dark |
|---|---|---|
| `success` | `#10B981` | `#34D399` |
| `warning` | `#F59E0B` | `#FBBF24` |
| `danger` | `#EF4444` | `#F87171` |
| `info` | `#3B82F6` | `#60A5FA` |
| `streak` (flame) | `#FF6B35` | `#FF7A47` |
| `xp` (gold) | `#F5B301` | `#FFC838` |

### Neutrals & surfaces (cool-tinted gray, slightly violet undertone)

| Token | Light | Dark |
|---|---|---|
| `bg.canvas` | `#F7F7FB` | `#0D0D14` |
| `bg.surface` (cards) | `#FFFFFF` | `#16161F` |
| `bg.raised` (sheets, popovers) | `#FFFFFF` | `#1D1D29` |
| `bg.sunken` (inputs, wells) | `#EFEFF6` | `#10101A` |
| `border.subtle` | `#E8E8F0` | `#262633` |
| `border.strong` | `#D4D4E0` | `#33334A` |
| `text.primary` | `#17171F` | `#F2F2F7` |
| `text.secondary` | `#5C5C6E` | `#A0A0B2` |
| `text.tertiary` | `#8E8EA0` | `#6E6E80` |
| `text.inverse` | `#FFFFFF` | `#17171F` |

Dark mode is **near-black with violet undertone** (`#0D0D14`), not pure black — cards remain visible, glassmorphism works, OLED still benefits. All pairings pass WCAG AA (4.5:1 body, 3:1 large text); `primary.500` on white is used at ≥18px or bold only, `primary.700` for small text links.

### Module accents (used sparingly: icons, empty states, category chips)

AI `#6C63FF` · Library `#0EA5E9` · Community `#F97316` · Groups `#10B981` · Marketplace `#EC4899` · Jobs `#3B82F6` · Tutoring `#8B5CF6` · Events `#F59E0B` · Focus `#14B8A6`

---

## 2. Typography

Primary UI face: **Inter** (variable). Kurdish/Arabic: **Rabar** (headings, licensed) + **Noto Sans Arabic** (body fallback) — loaded per-locale, matched metrics. Numerals: `tabular-nums` for GPA, timers, stats.

| Style | Size / Line | Weight | Use |
|---|---|---|---|
| `display` | 34 / 41 | 800 | Onboarding heroes, level-up |
| `title1` | 28 / 34 | 700 | Screen titles (large-title headers) |
| `title2` | 22 / 28 | 700 | Section headers, card titles |
| `title3` | 18 / 24 | 600 | List headers, sheet titles |
| `headline` | 16 / 22 | 600 | Card titles, buttons |
| `body` | 16 / 24 | 400 | Default reading text |
| `callout` | 15 / 20 | 400/500 | Secondary content |
| `subhead` | 14 / 20 | 500 | Meta rows, labels |
| `footnote` | 13 / 18 | 400 | Timestamps, helper text |
| `caption` | 11 / 14 | 500 | Badges, tab labels |
| `mono` | 14 / 20 | 400 | Code blocks (JetBrains Mono) |

Rules: max 2 weights per screen region; text respects OS Dynamic Type up to 1.4×; letter-spacing −0.4 on titles, 0 on body; RTL uses the same scale with mirrored alignment.

---

## 3. Spacing, Radius, Elevation, Motion

**Spacing** — 4pt base scale: `4 8 12 16 20 24 32 40 48 64`. Screen gutter 20, card padding 16, list-item vertical 12, section gap 28.

**Radius** — `xs 8` (chips) · `sm 12` (inputs, small cards) · `md 16` (cards — the default) · `lg 20` (sheets, modals) · `xl 28` (hero cards, FAB) · `full` (avatars, pills).

**Elevation** — soft, tinted, never harsh:
- `e1` card: `0 1 2 rgba(23,23,31,0.04), 0 2 8 rgba(23,23,31,0.04)`
- `e2` raised: `0 4 16 rgba(23,23,31,0.08)`
- `e3` floating (FAB, toast): `0 8 28 rgba(108,99,255,0.24)` (brand-tinted)
- Dark mode: elevation = lighter surface + 1px `border.subtle` (shadows don't read on dark).

**Glassmorphism** — reserved for 4 places so it stays special: tab bar, collapsible-header compact state, media overlays, streak/level-up celebration cards. Recipe: `expo-blur` intensity 40–60 + `rgba(surface, 0.72)` + 1px `rgba(255,255,255,0.12)` inner border.

**Motion** (Reanimated 3) — every animation from one token set:
- Durations: `fast 150ms` (press, toggle) · `base 250ms` (nav, sheets) · `slow 400ms` (celebrations).
- Spring: `damping 18, stiffness 220` (standard) · `damping 12, stiffness 180` (playful — streaks, XP).
- Signature micro-interactions: button press scale→0.97 + haptic light; like/heart pop 1→1.3→1 with particle burst; tab icon bounce on switch; XP counter rolls; streak flame flickers (Lottie); level-up = confetti + radial gradient sweep; skeleton shimmer 1.2s loop; pull-to-refresh custom logo spinner.
- `prefers-reduced-motion` → crossfades only, no springs/confetti.

---

## 4. Icon System

**Lucide** (via `lucide-react-native`) as the single icon family — 1.5px stroke, consistent geometry, tree-shakeable SVG. Sizes: 16 (inline) · 20 (list/meta) · 24 (default, tab bar) · 28 (feature tiles). Active tab = filled variant (custom filled set for the 5 tab icons); everything else outline. Module icons get their accent color at 12% opacity circular background (Notion-style feature tiles). Gamification assets (flame, gems, badges, trophies) are custom Lottie/SVG illustrations, not stock icons. All directional icons auto-mirror in RTL (`I18nManager`-aware wrapper).

---

## 5. Component Library (`src/shared/components/ui`)

All components: NativeWind-styled, theme-token-driven, RTL-aware, accessible (roles, labels, 44pt targets), typed variant props via `cva`-style API.

### Primitives
| Component | Variants / notes |
|---|---|
| `Text` | all type styles as `variant`; `color` token prop |
| `Button` | `primary · secondary · ghost · danger · gradient` × `sm md lg`; loading spinner morph; icon slots; press scale+haptic |
| `IconButton` | 40/44pt hit area, badge dot support |
| `Input` | label float, leading/trailing icons, error shake + message, clear button; `SearchInput` preset |
| `TextArea`, `OtpInput`, `Select` (sheet-based), `Checkbox`, `Radio`, `Switch`, `Slider` | |
| `Avatar` | image/initials/fallback gradient; sizes 24–96; `AvatarStack`; online dot; level ring option |
| `Badge`, `Chip` (selectable, removable), `Tag` | |
| `Card` | `flat · elevated · outlined · gradient · glass`; pressable w/ scale |
| `Divider`, `ProgressBar`, `ProgressRing` (animated, for goals/streaks) | |

### Layout & navigation
`Screen` (safe-area + scroll + refresh + keyboard handling in one) · `CollapsibleHeader` (large title → glass compact bar) · `TabBar` (custom: glass, animated pill indicator, center FAB notch option) · `SegmentedControl` (animated thumb) · `Sheet` (bottom sheet w/ detents, backdrop blur) · `Modal` · `FAB` (gradient, scroll-aware hide, expandable speed-dial) · `TopTabs` (community feeds)

### Feedback & states
`Skeleton` (per-layout presets: FeedSkeleton, CardGridSkeleton, ChatSkeleton…) · `EmptyState` (illustration + title + CTA — unique illustration per module) · `ErrorView` (retry) · `Toast` (success/error/info, swipe-dismiss, top glass) · `SuccessCheck` (Lottie draw-on) · `Confetti` · `OfflineBanner`

### Composite (shared across features)
`UserRow` (avatar + name + meta + follow button) · `PostCard` · `ResourceCard` (thumb, type badge, rating, downloads) · `ListingCard` (image, price tag) · `JobCard` · `EventCard` (date block + cover) · `GroupCard` · `TutorCard` (rating, rate/hr) · `NotificationRow` · `MessageBubble` (sent/received, media, reply preview, reactions) · `CommentThread` · `StatTile` · `StreakFlame` · `XpBar` · `LevelBadge` · `RatingStars` (display + input) · `PriceTag` · `CountdownTimer` · `QrTicket` (brandable ticket w/ QR)

### Media & AI-specific
`ImageViewer` (pinch/zoom gallery) · `VideoPlayer` · `FilePicker` · `CameraSheet` · `AudioWaveform` (voice input) · `MarkdownRenderer` (chat: code blocks + copy, LaTeX via KaTeX, tables) · `StreamingText` (token-by-token with cursor) · `PromptChip` · `FlashcardFlip` (3D flip gesture) · `PdfPreview`

Component development happens in a lightweight in-app **Gallery screen** (dev-only route) acting as a living style guide — every component with all variants, both themes, LTR+RTL toggle.
