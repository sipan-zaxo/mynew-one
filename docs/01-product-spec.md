# UniHub — Product Specification & User Flows

> Deliverables covered: **1. Product Specification**, **2. User Flow**

---

## 1. Vision

**UniHub** — *"Everything a university student needs in one app."*

A super-app for university students, launching in Iraq & the Kurdistan Region, architected from day one for multi-country, multi-university, multi-language expansion. It merges study tools (AI assistant, library, notes), social features (community, study groups), and life utilities (marketplace, jobs, tutoring, events) into a single premium experience.

**Quality bar:** Notion's polish, Discord's community feel, Duolingo's gamification, ChatGPT's AI UX, LinkedIn's professional layer.

## 2. Target Users & Personas

| Persona | Profile | Primary jobs-to-be-done |
|---|---|---|
| **Lana — The Achiever** | 2nd-year Medicine, Salahaddin University | Summarize lectures, generate MCQs, track GPA, maintain study streak |
| **Aram — The Socializer** | 3rd-year Engineering, University of Sulaimani | Community discussions, study groups, events, hackathons |
| **Zhilan — The Hustler** | 4th-year Business, University of Duhok | Find internships, sell used books, offer tutoring, build portfolio |
| **Karwan — The Freshman** | 1st-year CS, guest user initially | Find past exams, departmental notes, orientation events, ask seniors |

**Languages at launch:** English, Kurdish (Sorani — RTL), Kurdish (Kurmanji), Arabic (RTL). Full RTL support is a launch requirement, not an afterthought.

## 3. Core Value Propositions

1. **AI Study Assistant with RAG** — upload your actual lecture PDFs/slides and chat with them, generate flashcards/MCQs/exams grounded in *your* material, in *your* language.
2. **Department-scoped content** — every note, past exam, and resource is tagged to university → college → department → subject, so a 2nd-year Pharmacy student at UoS sees exactly what's relevant.
3. **One identity** — profile, XP, achievements, portfolio, and reputation carry across every module.
4. **Student economy** — marketplace, tutoring, and jobs built for the local context (cash-friendly, chat-first, city-based).

## 4. Module Specifications

### 4.1 Authentication & Onboarding
- Email/password with verification; Google & Apple OAuth; **Guest mode** (read-only browse of public content, upgrade prompt on any write action).
- Forgot password via email deep link (`unihub://reset-password`).
- Onboarding wizard (post-signup, skippable except university): Country → University → College → Department → Stage/Year → Interests (min 3) → Profile photo → Notification permission.
- Guest → full account conversion preserves nothing server-side (guests have no writes) but keeps local browsing state.

### 4.2 Home Dashboard
- Time-aware greeting with first name + localized daily motivation quote.
- **Streak flame** (Duolingo-style) with freeze tokens earned via XP.
- Horizontal "Continue studying" rail (last AI chats, last opened resources).
- Quick-action grid: AI Assistant, Library, Marketplace, Jobs, Study Groups, GPA, Focus, Events.
- Upcoming events (registered + department-relevant), recent notes from your department, community feed preview (top 3 posts).
- Collapsible large-title header → compact bar with search + notification bell (badge count) on scroll.

### 4.3 AI Study Assistant
- ChatGPT-class chat: streaming tokens, markdown + LaTeX + code blocks with syntax highlighting & copy, stop generation, regenerate, edit-and-resend.
- **Attachments:** PDF, PPTX, DOCX, images (OCR via vision model). Files become RAG documents (chunk → embed → pgvector).
- **Tools/modes:** Summarize, Explain chapter, Flashcard generator (saves to deck), MCQ generator, Mock exam generator (timed, graded), Translate (EN↔KU↔AR), Rewrite, Programming helper, Math solver (step-by-step), Study planner (generates schedule → optional calendar events).
- Voice input (device speech-to-text) and voice output (TTS playback per message).
- Conversation history with auto-titles, pinning, search; suggested prompts personalized by department.
- Free-tier quota (see Monetization) with graceful limit UI.

### 4.4 Smart Library
- Resource types: **Books, Slides, Research, Lab manuals, Notes, Past exams**.
- Faceted search: type, university, department, subject, stage, language, year, sort (relevance / newest / top rated / most downloaded). Full-text search (Postgres `tsvector`) + trigram fuzzy matching.
- Resource detail: preview (PDF first page), ratings (1–5 with breakdown), comments, bookmark, download (offline copy tracked), report.
- Upload flow with metadata wizard + moderation queue (auto-publish for trusted contributors ≥ level 5).

### 4.5 Notes Community
- Built on the same `resources` table (type=note) with a social layer: likes, trending algorithm (time-decayed engagement score), Top Contributors leaderboard (weekly/all-time), uploader XP rewards (upload +25 XP, per-download +2, per-like +1, capped daily).
- Category browse by department/subject; "Notes of the week" editorial slot.

### 4.6 Community (Reddit-style)
- Communities: Programming, Engineering, Medical, Agriculture, Business, Law, General + per-university spaces. Join/leave; moderators.
- Post types: text, images (≤10), video (≤3 min), **question** (accepted-answer flow), **poll** (2–6 options, duration, live results).
- Voting (up/down), threaded comments (2-level like modern Reddit mobile), share (deep link), save, report.
- Follow users → "Following" feed tab. Feeds: Home (joined + followed, ranked), Popular (university-wide), community-specific.

### 4.7 Study Groups
- Public (discoverable, join instantly) or private (invite link / approval).
- Real-time chat (Supabase Realtime): text, images, files, reply-to, reactions, delete-own; typing indicators; unread counts.
- Announcements channel (admins only), shared files tab, shared notes tab, group events with RSVP, member roles (owner / admin / member).

### 4.8 Marketplace
- Categories: Books, Laptops, Phones, Furniture, Calculators, Room rental, Apartment rental, Services, Other.
- Listing: ≤8 photos, title, description, price (IQD/USD), condition, category, city, negotiable flag.
- Search + filters (category, price range, city, condition); favorites; seller profile (listings, member-since, response rate).
- **Chat with seller** (shared DM system); mark as sold; renew/expire after 30 days; report listing.
- No in-app payments at launch — chat-and-meet model (local market reality). Escrow is a future phase.

### 4.9 Jobs & Internships
- Types: full-time, part-time, internship, remote, freelance. Company profiles (logo, about, open roles).
- Filters: type, city, department relevance, posted date. Bookmark; apply with resume (PDF upload, stored per-user, reusable) + optional cover note.
- Application status tracking: applied → viewed → shortlisted → rejected/hired (employer portal is Phase 2; launch = curated postings via admin + external apply links where needed).

### 4.10 Tutoring
- Tutor onboarding: subjects, bio, hourly rate, availability grid (weekly slots), online/in-person.
- Booking request → tutor accepts/declines → session confirmed → reminder notifications → post-session review (1–5 + text).
- Ratings aggregate on tutor profile. Online sessions link out to the group-chat/DM + external video link (in-app video is future).

### 4.11 Events
- Types: university events, hackathons, seminars, competitions, workshops. Organizer accounts (verified badge).
- Detail: cover, date/time, venue + map link, capacity, description, speakers.
- Register → **QR ticket** (signed payload, offline-verifiable) → reminder push (24h + 1h before). Organizer check-in scanner screen.

### 4.12 Student Profile
- Public: photo, cover, name, bio, university/department/stage, skills (tags), certificates, projects (title/desc/link/images), portfolio link, achievements/badges, XP level, contribution stats, uploaded notes, posts.
- Private tabs: bookmarks (all types, filterable), saved jobs, saved listings, resume manager, drafts.
- Follow/followers; block; share profile (deep link + QR).

### 4.13 Gamification
- **XP** for study & contribution actions (AI sessions, uploads, accepted answers, focus minutes, streak days). Anti-abuse: daily caps per action type, server-side only.
- **Levels** 1–50 (exponential curve), level-up animation + confetti.
- **Achievements** (~40 at launch: "First Note", "7-Day Flame", "Exam Slayer", "Helpful Hand"…), each with icon, rarity tier, XP bonus.
- **Daily goals** (study 25 min, review 10 flashcards…) — pick 1–3, resets midnight local.
- **Streak** = any qualifying study action per day; streak-freeze tokens.
- **Leaderboards:** weekly XP — department, university, national; opt-out available.

### 4.14 GPA Calculator
- Simple mode (courses + credits + grade → GPA), semester mode (saved semesters), CGPA across semesters.
- Supports 4.0 scale and Iraqi 100-point system with per-university grade-scale presets. Works fully offline; syncs when signed in.

### 4.15 Focus Mode
- Pomodoro (25/5 default, customizable), ambient sounds (lo-fi, rain, white noise, café — bundled audio, looped), session tagging by subject.
- Daily goal ring, weekly bar chart, total focus stats, XP per completed session; keeps screen awake; notification if user leaves mid-session ("Your session is waiting…").

### 4.16 Notifications
- Realtime in-app center (grouped by day, read/unread) + Expo push.
- Categories (each toggleable): social (likes/comments/follows), messages, groups, jobs, marketplace chat, events/reminders, study reminders, streak-saver ("🔥 Your 12-day streak ends in 3 hours!"), announcements.
- Smart batching ("Aram and 5 others liked your note").

### 4.17 Settings
- Appearance: system/light/dark, accent theme.
- Language (EN / Sorani / Kurmanji / AR) with instant RTL flip.
- Notification preferences (per category), privacy (profile visibility, who can DM, leaderboard opt-out), blocked users, data export/delete account (GDPR-style), support (in-app form), about/licenses/version.

## 5. Non-Functional Requirements

| Area | Requirement |
|---|---|
| Performance | Cold start < 2.5s mid-range Android; 60fps lists via FlashList; screen TTI < 500ms cached |
| Offline | Read cache for feeds/library/notes; GPA + Focus fully offline; mutation queue for likes/bookmarks |
| Accessibility | WCAG AA contrast, dynamic type, screen-reader labels, 44pt touch targets, reduced-motion support |
| Localization | i18n from day 1; RTL mirrored layouts; localized dates/numbers |
| Scale target | 100k MAU year 1; DB designed for 1M+ users |
| Platforms | iOS 15+, Android 8+ (Expo); tablet-adaptive layouts |

## 6. User Flows

### 6.1 First-run → Activated user
```
Splash → Onboarding carousel (3 slides, skippable)
 → Auth choice: [Sign up] [Log in] [Google] [Apple] [Continue as guest]
   Sign up → email+password → verify email (OTP/link) →
   Onboarding wizard: Country → University → College → Department → Stage
     → Interests (≥3) → Photo (optional) → Push permission (contextual ask)
 → Home Dashboard (personalized immediately from department)
Guest → Home Dashboard (browse-only; any write action → "Create your account" sheet)
```

### 6.2 AI study session (core loop)
```
Home → AI Assistant → [+ New chat | Recent chat]
 → attach lecture PDF → "processing" chip (upload → parse → embed)
 → ask "summarize chapter 3 in Kurdish" → streamed answer w/ citations to pages
 → tap "Generate flashcards" quick action → deck preview → Save deck
 → deck lives in Library > My decks; review grants XP; streak day secured
```

### 6.3 Find & use a past exam
```
Home → Library → filter: type=Past exam, subject=Anatomy, year=2024
 → result list → detail (preview, rating 4.6, 230 downloads)
 → Download (offline) → Rate ★★★★★ → Bookmark
```

### 6.4 Community question → accepted answer
```
Community → "Programming" → FAB → Post type: Question
 → title + body + code block + image → Post
 → replies arrive (push) → author taps ✓ Accept on best answer
 → answerer +50 XP, "Helpful Hand" progress; question badge turns green
```

### 6.5 Sell a textbook
```
Marketplace → FAB "Sell" → photos (camera/gallery) → category: Books
 → title/price/condition/city → Publish (moderation: auto + report-based)
 → buyer taps "Chat" → DM thread with listing card pinned
 → agree to meet → seller taps "Mark as sold" → prompt buyer rating (optional)
```

### 6.6 Book a tutor
```
Tutoring → filter subject "Calculus" → tutor profile (4.9★, 12 reviews)
 → Availability grid → pick slot → Request booking (+note)
 → tutor accepts (push) → session card w/ countdown + reminder
 → after session → both prompted to review
```

### 6.7 Attend an event
```
Events → "AI Hackathon — UKH" → Register → QR ticket saved to Profile
 → 24h & 1h reminder pushes → at venue: organizer scans QR → checked in ✓
```

### 6.8 Streak-saver loop (retention)
```
20:00 local, no qualifying action today & streak ≥ 3
 → push "🔥 3 hours left to keep your 12-day streak"
 → deep link to Focus Mode quick 10-min session → streak preserved
```

## 7. Success Metrics (North Stars)

- **Activation:** % of signups completing onboarding + 1 core action in 24h (target 60%).
- **Retention:** D7 ≥ 35%, D30 ≥ 20% (gamification + streaks are the lever).
- **Core engagement:** weekly AI sessions/user; notes uploaded/week; DAU/MAU ≥ 0.4.
- **Supply health:** listings created/week, % departments with ≥ 20 resources.
