# UniHub — Database Schema (Supabase / PostgreSQL)

> Deliverable covered: **5. Database Schema** (tables, relationships, indexes, RLS policies, storage buckets)

Conventions: `uuid` PKs (`gen_random_uuid()`), `created_at timestamptz default now()`, `updated_at` via trigger, soft-delete only where recovery matters (`deleted_at`). All counters are **denormalized columns maintained by triggers** (never client-written). Extensions: `pgvector`, `pg_trgm`, `pgcrypto`.

---

## 1. Entity-Relationship Overview

```
countries ─< universities ─< colleges ─< departments ─< subjects
                                              │
profiles >─ department          profiles ─< user_interests >─ interests
profiles ─< follows >─ profiles          profiles ─< blocks >─ profiles
profiles ─< devices (push tokens)        profiles ─1 user_settings

resources (library+notes) >─ subject/department/uploader
  ├─< resource_ratings  ├─< comments (polymorphic)  ├─< bookmarks (polymorphic)
  └─< downloads

communities ─< community_members        communities ─< posts
posts ─< post_media  ─< poll_options ─< poll_votes  ─< post_votes  ─< comments

groups ─< group_members ─< group_messages ─< group_files ─< group_events

conversations ─< conversation_participants ─< messages   (DMs + marketplace chat)

listings ─< listing_images ─< favorites(bookmarks)        listings > seller(profiles)

companies ─< jobs ─< job_applications > resumes

tutor_profiles ─< tutor_subjects ─< tutor_availability ─< bookings ─< tutor_reviews

events ─< event_registrations (QR)      organizers > profiles

ai_conversations ─< ai_messages         ai_documents ─< ai_chunks (vector)
flashcard_decks ─< flashcards           quizzes ─< quiz_questions

xp_transactions · user_achievements >─ achievements · streaks · daily_goals
focus_sessions · gpa_semesters ─< gpa_courses
notifications · reports · notification_prefs (in user_settings)
```

---

## 2. Tables

### 2.1 Geography & Academic Structure

```sql
create table countries (
  id          smallint primary key generated always as identity,
  code        text not null unique,            -- 'IQ'
  name        jsonb not null                   -- {"en":"Iraq","ckb":"عێراق","ar":"العراق"}
);

create table universities (
  id          uuid primary key default gen_random_uuid(),
  country_id  smallint not null references countries(id),
  name        jsonb not null,
  slug        text not null unique,            -- 'salahaddin-university'
  city        text not null,
  logo_url    text,
  is_active   boolean not null default true
);

create table colleges (
  id            uuid primary key default gen_random_uuid(),
  university_id uuid not null references universities(id) on delete cascade,
  name          jsonb not null
);

create table departments (
  id          uuid primary key default gen_random_uuid(),
  college_id  uuid not null references colleges(id) on delete cascade,
  name        jsonb not null,
  stages      smallint not null default 4      -- years of study
);

create table subjects (
  id            uuid primary key default gen_random_uuid(),
  department_id uuid not null references departments(id) on delete cascade,
  name          jsonb not null,
  stage         smallint not null,             -- which year
  semester      smallint
);

create table interests (
  id    smallint primary key generated always as identity,
  slug  text not null unique,                  -- 'programming', 'medicine'…
  name  jsonb not null,
  icon  text not null
);
```

### 2.2 Users

```sql
create table profiles (
  id             uuid primary key references auth.users(id) on delete cascade,
  username       text not null unique check (username ~ '^[a-z0-9_]{3,20}$'),
  full_name      text not null,
  avatar_url     text,
  cover_url      text,
  bio            text check (char_length(bio) <= 300),
  university_id  uuid references universities(id),
  department_id  uuid references departments(id),
  stage          smallint,
  skills         text[] not null default '{}',
  portfolio_url  text,
  role           text not null default 'student'
                 check (role in ('student','tutor','organizer','moderator','admin')),
  -- gamification (trigger/Edge-Function maintained)
  xp             integer not null default 0,
  level          smallint not null default 1,
  streak_current smallint not null default 0,
  streak_longest smallint not null default 0,
  streak_freezes smallint not null default 0,
  last_active_date date,
  -- denormalized counters
  followers_count int not null default 0,
  following_count int not null default 0,
  uploads_count   int not null default 0,
  is_verified    boolean not null default false,
  onboarded_at   timestamptz,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);

create table user_settings (
  user_id            uuid primary key references profiles(id) on delete cascade,
  language           text not null default 'en' check (language in ('en','ckb','kmr','ar')),
  theme              text not null default 'system',
  notif_prefs        jsonb not null default '{}',   -- {social:true, jobs:true, …}
  profile_visibility text not null default 'public' check (profile_visibility in ('public','university','private')),
  dm_permission      text not null default 'everyone' check (dm_permission in ('everyone','following','nobody')),
  leaderboard_optout boolean not null default false
);

create table user_interests (
  user_id     uuid references profiles(id) on delete cascade,
  interest_id smallint references interests(id) on delete cascade,
  primary key (user_id, interest_id)
);

create table follows (
  follower_id  uuid references profiles(id) on delete cascade,
  following_id uuid references profiles(id) on delete cascade,
  created_at   timestamptz not null default now(),
  primary key (follower_id, following_id),
  check (follower_id <> following_id)
);

create table blocks (
  blocker_id uuid references profiles(id) on delete cascade,
  blocked_id uuid references profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id)
);

create table devices (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references profiles(id) on delete cascade,
  expo_token text not null unique,
  platform   text not null check (platform in ('ios','android')),
  updated_at timestamptz not null default now()
);
```

### 2.3 Library & Notes (unified `resources`)

```sql
create table resources (
  id            uuid primary key default gen_random_uuid(),
  uploader_id   uuid not null references profiles(id),
  type          text not null check (type in ('book','slides','research','lab_manual','note','past_exam')),
  title         text not null,
  description   text,
  subject_id    uuid references subjects(id),
  department_id uuid references departments(id),
  university_id uuid references universities(id),
  stage         smallint,
  language      text not null default 'en',
  year          smallint,                          -- e.g. exam year
  file_path     text not null,                     -- storage object path
  file_type     text not null,                     -- pdf|pptx|docx|image
  file_size     integer not null,
  page_count    smallint,
  thumbnail_path text,
  status        text not null default 'pending'
                check (status in ('pending','published','rejected','removed')),
  -- denormalized (trigger-maintained)
  avg_rating    numeric(2,1) not null default 0,
  ratings_count int not null default 0,
  downloads_count int not null default 0,
  likes_count   int not null default 0,
  comments_count int not null default 0,
  trending_score numeric not null default 0,       -- recomputed by cron
  search_tsv    tsvector generated always as
                (to_tsvector('simple', title || ' ' || coalesce(description,''))) stored,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

create table resource_ratings (
  resource_id uuid references resources(id) on delete cascade,
  user_id     uuid references profiles(id) on delete cascade,
  stars       smallint not null check (stars between 1 and 5),
  created_at  timestamptz not null default now(),
  primary key (resource_id, user_id)
);

create table resource_likes (
  resource_id uuid references resources(id) on delete cascade,
  user_id     uuid references profiles(id) on delete cascade,
  created_at  timestamptz not null default now(),
  primary key (resource_id, user_id)
);

create table downloads (
  id          uuid primary key default gen_random_uuid(),
  resource_id uuid not null references resources(id) on delete cascade,
  user_id     uuid not null references profiles(id) on delete cascade,
  created_at  timestamptz not null default now(),
  unique (resource_id, user_id)
);

-- Polymorphic bookmarks: one table for resources/posts/listings/jobs/events
create table bookmarks (
  user_id     uuid references profiles(id) on delete cascade,
  entity_type text not null check (entity_type in ('resource','post','listing','job','event','tutor')),
  entity_id   uuid not null,
  created_at  timestamptz not null default now(),
  primary key (user_id, entity_type, entity_id)
);

-- Polymorphic comments: resources + posts + listings(questions) + events
create table comments (
  id           uuid primary key default gen_random_uuid(),
  author_id    uuid not null references profiles(id),
  entity_type  text not null check (entity_type in ('resource','post','event')),
  entity_id    uuid not null,
  parent_id    uuid references comments(id) on delete cascade,  -- 1-level threading
  body         text not null check (char_length(body) between 1 and 5000),
  likes_count  int not null default 0,
  is_accepted  boolean not null default false,   -- accepted answer on question posts
  deleted_at   timestamptz,
  created_at   timestamptz not null default now()
);

create table comment_likes (
  comment_id uuid references comments(id) on delete cascade,
  user_id    uuid references profiles(id) on delete cascade,
  primary key (comment_id, user_id)
);
```

### 2.4 Community

```sql
create table communities (
  id            uuid primary key default gen_random_uuid(),
  slug          text not null unique,
  name          jsonb not null,
  description   text,
  icon_url      text,
  cover_url     text,
  university_id uuid references universities(id),  -- null = global (Programming, Medical…)
  members_count int not null default 0,
  created_by    uuid references profiles(id),
  created_at    timestamptz not null default now()
);

create table community_members (
  community_id uuid references communities(id) on delete cascade,
  user_id      uuid references profiles(id) on delete cascade,
  role         text not null default 'member' check (role in ('member','moderator','owner')),
  joined_at    timestamptz not null default now(),
  primary key (community_id, user_id)
);

create table posts (
  id             uuid primary key default gen_random_uuid(),
  community_id   uuid not null references communities(id) on delete cascade,
  author_id      uuid not null references profiles(id),
  type           text not null check (type in ('text','image','video','question','poll')),
  title          text check (char_length(title) <= 300),
  body           text check (char_length(body) <= 20000),
  is_answered    boolean not null default false,   -- question type
  poll_ends_at   timestamptz,                      -- poll type
  upvotes        int not null default 0,
  downvotes      int not null default 0,
  comments_count int not null default 0,
  hot_score      numeric not null default 0,       -- time-decayed ranking, cron
  status         text not null default 'published'
                 check (status in ('published','removed','pending_review')),
  search_tsv     tsvector generated always as
                 (to_tsvector('simple', coalesce(title,'') || ' ' || coalesce(body,''))) stored,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);

create table post_media (
  id        uuid primary key default gen_random_uuid(),
  post_id   uuid not null references posts(id) on delete cascade,
  kind      text not null check (kind in ('image','video')),
  path      text not null,
  width     int, height int, duration_s int,
  position  smallint not null default 0
);

create table poll_options (
  id       uuid primary key default gen_random_uuid(),
  post_id  uuid not null references posts(id) on delete cascade,
  label    text not null,
  votes    int not null default 0,
  position smallint not null default 0
);

create table poll_votes (
  post_id   uuid references posts(id) on delete cascade,
  option_id uuid references poll_options(id) on delete cascade,
  user_id   uuid references profiles(id) on delete cascade,
  primary key (post_id, user_id)          -- one vote per poll
);

create table post_votes (
  post_id    uuid references posts(id) on delete cascade,
  user_id    uuid references profiles(id) on delete cascade,
  value      smallint not null check (value in (-1, 1)),
  created_at timestamptz not null default now(),
  primary key (post_id, user_id)
);
```

### 2.5 Study Groups

```sql
create table groups (
  id            uuid primary key default gen_random_uuid(),
  name          text not null,
  description   text,
  avatar_url    text,
  is_private    boolean not null default false,
  invite_code   text unique default encode(gen_random_bytes(6), 'hex'),
  university_id uuid references universities(id),
  subject_id    uuid references subjects(id),
  members_count int not null default 0,
  created_by    uuid not null references profiles(id),
  created_at    timestamptz not null default now()
);

create table group_members (
  group_id  uuid references groups(id) on delete cascade,
  user_id   uuid references profiles(id) on delete cascade,
  role      text not null default 'member' check (role in ('member','admin','owner')),
  last_read_at timestamptz not null default now(),   -- unread counts
  joined_at timestamptz not null default now(),
  primary key (group_id, user_id)
);

create table group_messages (
  id          uuid primary key default gen_random_uuid(),
  group_id    uuid not null references groups(id) on delete cascade,
  sender_id   uuid not null references profiles(id),
  kind        text not null default 'text'
              check (kind in ('text','image','file','announcement','system')),
  body        text,
  file_path   text, file_name text, file_size int,
  reply_to_id uuid references group_messages(id),
  reactions   jsonb not null default '{}',           -- {"👍":["uid1"...]}
  deleted_at  timestamptz,
  created_at  timestamptz not null default now()
);

create table group_events (
  id        uuid primary key default gen_random_uuid(),
  group_id  uuid not null references groups(id) on delete cascade,
  title     text not null,
  starts_at timestamptz not null,
  location  text,
  created_by uuid not null references profiles(id)
);
```

### 2.6 Direct Messages (DMs + marketplace chat)

```sql
create table conversations (
  id           uuid primary key default gen_random_uuid(),
  kind         text not null default 'dm' check (kind in ('dm','marketplace')),
  listing_id   uuid references listings(id),        -- pinned listing card for marketplace chats
  last_message_at timestamptz not null default now(),
  created_at   timestamptz not null default now()
);

create table conversation_participants (
  conversation_id uuid references conversations(id) on delete cascade,
  user_id         uuid references profiles(id) on delete cascade,
  last_read_at    timestamptz not null default now(),
  is_archived     boolean not null default false,
  primary key (conversation_id, user_id)
);

create table messages (
  id              uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references conversations(id) on delete cascade,
  sender_id       uuid not null references profiles(id),
  body            text,
  image_path      text,
  deleted_at      timestamptz,
  created_at      timestamptz not null default now()
);
```

### 2.7 Marketplace

```sql
create table listings (
  id           uuid primary key default gen_random_uuid(),
  seller_id    uuid not null references profiles(id),
  category     text not null check (category in ('books','laptops','phones','furniture',
               'calculators','room_rental','apartment_rental','services','other')),
  title        text not null,
  description  text not null,
  price        numeric(12,0) not null check (price >= 0),
  currency     text not null default 'IQD' check (currency in ('IQD','USD')),
  is_negotiable boolean not null default true,
  condition    text check (condition in ('new','like_new','good','fair')),
  city         text not null,
  status       text not null default 'active'
               check (status in ('active','sold','expired','removed')),
  favorites_count int not null default 0,
  views_count  int not null default 0,
  expires_at   timestamptz not null default now() + interval '30 days',
  search_tsv   tsvector generated always as
               (to_tsvector('simple', title || ' ' || description)) stored,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

create table listing_images (
  id         uuid primary key default gen_random_uuid(),
  listing_id uuid not null references listings(id) on delete cascade,
  path       text not null,
  position   smallint not null default 0
);
```

### 2.8 Jobs

```sql
create table companies (
  id          uuid primary key default gen_random_uuid(),
  name        text not null,
  slug        text not null unique,
  logo_url    text,
  about       text,
  website     text,
  city        text,
  is_verified boolean not null default false,
  created_by  uuid references profiles(id)
);

create table jobs (
  id            uuid primary key default gen_random_uuid(),
  company_id    uuid not null references companies(id) on delete cascade,
  title         text not null,
  description   text not null,
  type          text not null check (type in ('full_time','part_time','internship','remote','freelance')),
  city          text,
  salary_min    numeric, salary_max numeric, salary_currency text default 'IQD',
  department_ids uuid[] not null default '{}',       -- relevance targeting
  apply_url     text,                                -- external apply (optional)
  status        text not null default 'open' check (status in ('open','closed','draft')),
  applications_count int not null default 0,
  expires_at    timestamptz,
  search_tsv    tsvector generated always as
                (to_tsvector('simple', title || ' ' || description)) stored,
  created_at    timestamptz not null default now()
);

create table resumes (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references profiles(id) on delete cascade,
  file_path  text not null,
  file_name  text not null,
  is_default boolean not null default false,
  created_at timestamptz not null default now()
);

create table job_applications (
  id         uuid primary key default gen_random_uuid(),
  job_id     uuid not null references jobs(id) on delete cascade,
  user_id    uuid not null references profiles(id) on delete cascade,
  resume_id  uuid references resumes(id),
  cover_note text check (char_length(cover_note) <= 2000),
  status     text not null default 'applied'
             check (status in ('applied','viewed','shortlisted','rejected','hired')),
  created_at timestamptz not null default now(),
  unique (job_id, user_id)
);
```

### 2.9 Tutoring

```sql
create table tutor_profiles (
  user_id      uuid primary key references profiles(id) on delete cascade,
  headline     text not null,
  about        text,
  hourly_rate  numeric(12,0) not null,
  currency     text not null default 'IQD',
  mode         text not null default 'both' check (mode in ('online','in_person','both')),
  city         text,
  avg_rating   numeric(2,1) not null default 0,
  reviews_count int not null default 0,
  sessions_count int not null default 0,
  is_active    boolean not null default true,
  created_at   timestamptz not null default now()
);

create table tutor_subjects (
  tutor_id   uuid references tutor_profiles(user_id) on delete cascade,
  subject_id uuid references subjects(id) on delete cascade,
  primary key (tutor_id, subject_id)
);

create table tutor_availability (
  id        uuid primary key default gen_random_uuid(),
  tutor_id  uuid not null references tutor_profiles(user_id) on delete cascade,
  weekday   smallint not null check (weekday between 0 and 6),
  start_min smallint not null,       -- minutes from midnight
  end_min   smallint not null,
  check (end_min > start_min)
);

create table bookings (
  id         uuid primary key default gen_random_uuid(),
  tutor_id   uuid not null references tutor_profiles(user_id),
  student_id uuid not null references profiles(id),
  subject_id uuid references subjects(id),
  starts_at  timestamptz not null,
  duration_min smallint not null default 60,
  note       text,
  status     text not null default 'requested'
             check (status in ('requested','accepted','declined','cancelled','completed','no_show')),
  meeting_url text,
  created_at timestamptz not null default now()
);

create table tutor_reviews (
  booking_id uuid primary key references bookings(id),
  tutor_id   uuid not null references tutor_profiles(user_id) on delete cascade,
  student_id uuid not null references profiles(id),
  stars      smallint not null check (stars between 1 and 5),
  body       text check (char_length(body) <= 1000),
  created_at timestamptz not null default now()
);
```

### 2.10 Events

```sql
create table events (
  id             uuid primary key default gen_random_uuid(),
  organizer_id   uuid not null references profiles(id),
  university_id  uuid references universities(id),
  type           text not null check (type in ('university','hackathon','seminar','competition','workshop')),
  title          text not null,
  description    text not null,
  cover_path     text,
  venue          text not null,
  map_url        text,
  starts_at      timestamptz not null,
  ends_at        timestamptz,
  capacity       int,
  registrations_count int not null default 0,
  status         text not null default 'published'
                 check (status in ('draft','published','cancelled','completed')),
  created_at     timestamptz not null default now()
);

create table event_registrations (
  id          uuid primary key default gen_random_uuid(),
  event_id    uuid not null references events(id) on delete cascade,
  user_id     uuid not null references profiles(id) on delete cascade,
  ticket_code text not null unique,          -- signed by Edge Function (HMAC)
  checked_in_at timestamptz,
  created_at  timestamptz not null default now(),
  unique (event_id, user_id)
);
```

### 2.11 AI

```sql
create table ai_conversations (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references profiles(id) on delete cascade,
  title      text not null default 'New chat',
  mode       text not null default 'chat'
             check (mode in ('chat','summarize','flashcards','mcq','exam','translate',
                             'rewrite','code','math','planner')),
  is_pinned  boolean not null default false,
  last_message_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

create table ai_messages (
  id              uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references ai_conversations(id) on delete cascade,
  role            text not null check (role in ('user','assistant','system','tool')),
  content         text not null,
  attachments     jsonb not null default '[]',   -- [{documentId, name, type}]
  tokens_in       int, tokens_out int,
  created_at      timestamptz not null default now()
);

create table ai_documents (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references profiles(id) on delete cascade,
  resource_id uuid references resources(id),      -- when a library file is used for RAG
  name        text not null,
  file_path   text not null,
  file_type   text not null,
  status      text not null default 'processing'
              check (status in ('processing','ready','failed')),
  page_count  smallint,
  created_at  timestamptz not null default now()
);

create table ai_chunks (
  id          uuid primary key default gen_random_uuid(),
  document_id uuid not null references ai_documents(id) on delete cascade,
  user_id     uuid not null references profiles(id) on delete cascade,  -- RLS shortcut
  content     text not null,
  page        smallint,
  embedding   vector(1536) not null
);

create table ai_usage (
  user_id    uuid references profiles(id) on delete cascade,
  day        date not null default current_date,
  messages   int not null default 0,
  tokens     int not null default 0,
  files      int not null default 0,
  primary key (user_id, day)
);

create table flashcard_decks (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null references profiles(id) on delete cascade,
  title           text not null,
  subject_id      uuid references subjects(id),
  source_document uuid references ai_documents(id),
  cards_count     int not null default 0,
  created_at      timestamptz not null default now()
);

create table flashcards (
  id         uuid primary key default gen_random_uuid(),
  deck_id    uuid not null references flashcard_decks(id) on delete cascade,
  front      text not null,
  back       text not null,
  -- SM-2 spaced repetition state
  ease       numeric not null default 2.5,
  interval_d int not null default 0,
  due_at     timestamptz not null default now(),
  position   int not null default 0
);

create table quizzes (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references profiles(id) on delete cascade,
  title      text not null,
  kind       text not null check (kind in ('mcq','exam')),
  duration_min smallint,
  questions  jsonb not null,        -- [{q, options[], answerIdx, explanation}]
  best_score numeric,
  attempts   int not null default 0,
  created_at timestamptz not null default now()
);
```

### 2.12 Gamification, Focus, GPA

```sql
create table xp_transactions (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references profiles(id) on delete cascade,
  action     text not null,          -- 'note_upload','focus_session','accepted_answer'…
  amount     int not null,
  entity_type text, entity_id uuid,  -- provenance
  created_at timestamptz not null default now()
);

create table achievements (
  id          smallint primary key generated always as identity,
  slug        text not null unique,
  name        jsonb not null,
  description jsonb not null,
  icon        text not null,
  rarity      text not null check (rarity in ('common','rare','epic','legendary')),
  xp_reward   int not null default 0,
  criteria    jsonb not null         -- {action:'note_upload', count:10}
);

create table user_achievements (
  user_id        uuid references profiles(id) on delete cascade,
  achievement_id smallint references achievements(id) on delete cascade,
  unlocked_at    timestamptz not null default now(),
  primary key (user_id, achievement_id)
);

create table daily_goals (
  user_id    uuid references profiles(id) on delete cascade,
  day        date not null default current_date,
  goal_type  text not null,          -- 'focus_25','flashcards_10','note_read'
  target     int not null,
  progress   int not null default 0,
  completed  boolean not null default false,
  primary key (user_id, day, goal_type)
);

create table focus_sessions (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references profiles(id) on delete cascade,
  subject_id  uuid references subjects(id),
  duration_min smallint not null,
  completed   boolean not null,
  started_at  timestamptz not null,
  ended_at    timestamptz
);

create table gpa_semesters (
  id       uuid primary key default gen_random_uuid(),
  user_id  uuid not null references profiles(id) on delete cascade,
  name     text not null,
  scale    text not null default 'iraqi_100' check (scale in ('gpa_4','iraqi_100')),
  position smallint not null default 0
);

create table gpa_courses (
  id          uuid primary key default gen_random_uuid(),
  semester_id uuid not null references gpa_semesters(id) on delete cascade,
  name        text not null,
  credits     numeric(4,1) not null,
  grade       numeric(5,2) not null
);
```

### 2.13 Notifications & Moderation

```sql
create table notifications (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references profiles(id) on delete cascade,
  type       text not null,          -- 'like','comment','follow','message','job','event_reminder','streak','achievement','system'
  actor_id   uuid references profiles(id),
  entity_type text, entity_id uuid,
  title      text not null,
  body       text,
  data       jsonb not null default '{}',   -- deep-link payload
  read_at    timestamptz,
  created_at timestamptz not null default now()
);

create table reports (
  id          uuid primary key default gen_random_uuid(),
  reporter_id uuid not null references profiles(id),
  entity_type text not null,         -- post|comment|resource|listing|profile|message
  entity_id   uuid not null,
  reason      text not null check (reason in ('spam','harassment','inappropriate','copyright','scam','other')),
  detail      text,
  status      text not null default 'open' check (status in ('open','actioned','dismissed')),
  created_at  timestamptz not null default now()
);
```

---

## 3. Indexes

```sql
-- Academic lookups
create index on colleges (university_id);
create index on departments (college_id);
create index on subjects (department_id, stage);

-- Profiles
create index on profiles (university_id, department_id);
create index profiles_username_trgm on profiles using gin (username gin_trgm_ops);
create index profiles_fullname_trgm on profiles using gin (full_name gin_trgm_ops);

-- Resources: the hot path
create index on resources (department_id, type, status, created_at desc);
create index on resources (subject_id, type, status);
create index on resources (uploader_id, created_at desc);
create index on resources (status, trending_score desc);
create index resources_search on resources using gin (search_tsv);

-- Feeds (keyset pagination → composite desc indexes)
create index on posts (community_id, status, created_at desc);
create index on posts (community_id, status, hot_score desc);
create index on posts (author_id, created_at desc);
create index posts_search on posts using gin (search_tsv);
create index on comments (entity_type, entity_id, created_at);
create index on comments (parent_id);

-- Social
create index on follows (following_id);          -- "who follows me"
create index on bookmarks (user_id, entity_type, created_at desc);

-- Chat
create index on group_messages (group_id, created_at desc);
create index on messages (conversation_id, created_at desc);
create index on conversation_participants (user_id, is_archived);

-- Marketplace / Jobs / Events
create index on listings (status, category, city, created_at desc);
create index on listings (seller_id, status);
create index listings_search on listings using gin (search_tsv);
create index on jobs (status, type, created_at desc);
create index jobs_search on jobs using gin (search_tsv);
create index on events (status, starts_at);
create index on event_registrations (user_id);

-- AI / vector search (per-user corpora stay small → good recall with lists=100)
create index on ai_chunks using ivfflat (embedding vector_cosine_ops) with (lists = 100);
create index on ai_chunks (document_id);
create index on ai_messages (conversation_id, created_at);
create index on ai_conversations (user_id, last_message_at desc);

-- Gamification
create index on xp_transactions (user_id, created_at desc);
create index on focus_sessions (user_id, started_at desc);
create index on notifications (user_id, created_at desc) where read_at is null;
```

---

## 4. Row-Level Security

RLS is **enabled on every table**. Patterns (representative policies shown; every table gets the same treatment in migrations):

```sql
-- Helper: current user id
create or replace function auth_uid() returns uuid
  language sql stable as $$ select auth.uid() $$;

-- Helper: blocked-either-way check (used in social policies)
create or replace function is_blocked(a uuid, b uuid) returns boolean
  language sql stable security definer as $$
    select exists (select 1 from blocks
      where (blocker_id = a and blocked_id = b) or (blocker_id = b and blocked_id = a));
$$;
```

### Pattern A — Public-read, owner-write (resources, posts, listings, events, profiles)

```sql
alter table resources enable row level security;

create policy "read published"
  on resources for select
  using (status = 'published' or uploader_id = auth_uid());

create policy "insert own"
  on resources for insert
  with check (uploader_id = auth_uid());

create policy "update own"           -- status changes only via Edge Fn (service role)
  on resources for update
  using (uploader_id = auth_uid())
  with check (uploader_id = auth_uid()
              and status in ('pending','removed'));  -- user can't self-publish
```

### Pattern B — Owner-only (ai_*, flashcards, quizzes, gpa_*, focus_sessions, resumes, bookmarks, devices, user_settings, daily_goals)

```sql
alter table ai_conversations enable row level security;
create policy "owner all" on ai_conversations
  for all using (user_id = auth_uid()) with check (user_id = auth_uid());
-- ai_chunks carries user_id specifically so this same cheap policy applies to vector search
```

### Pattern C — Membership-gated (groups, group_messages, conversations, messages)

```sql
create or replace function is_group_member(gid uuid) returns boolean
  language sql stable security definer as $$
    select exists (select 1 from group_members
                   where group_id = gid and user_id = auth.uid());
$$;

create policy "members read" on group_messages for select
  using (is_group_member(group_id));

create policy "members write" on group_messages for insert
  with check (sender_id = auth_uid() and is_group_member(group_id));

create policy "read public groups or joined" on groups for select
  using (not is_private or is_group_member(id));

-- DMs
create policy "participants read" on messages for select
  using (exists (select 1 from conversation_participants cp
                 where cp.conversation_id = messages.conversation_id
                   and cp.user_id = auth_uid()));
```

### Pattern D — Append-only social actions (likes, votes, follows, ratings, downloads)

```sql
create policy "read all"    on post_votes for select using (true);
create policy "vote self"   on post_votes for insert with check (user_id = auth_uid());
create policy "change own"  on post_votes for update using (user_id = auth_uid());
create policy "remove own"  on post_votes for delete using (user_id = auth_uid());
```

### Pattern E — Server-only (xp_transactions, notifications insert, ai_usage, reports review, event ticket check-in)

```sql
-- No insert policy for authenticated role ⇒ only service-role (Edge Functions) can write.
create policy "read own xp" on xp_transactions for select using (user_id = auth_uid());
create policy "read own notifications" on notifications for select using (user_id = auth_uid());
create policy "mark read" on notifications for update
  using (user_id = auth_uid()) with check (user_id = auth_uid());
```

### Pattern F — Visibility & blocks (profiles, DMs)

```sql
create policy "profiles visible" on profiles for select
  using (
    id = auth_uid()
    or not is_blocked(id, auth_uid())
       and (
         (select profile_visibility from user_settings where user_id = profiles.id) = 'public'
         or ((select profile_visibility from user_settings where user_id = profiles.id) = 'university'
             and university_id = (select university_id from profiles where id = auth_uid()))
       )
  );
```

**Guest (anonymous auth) users:** get `authenticated` role in Supabase; write policies above still block meaningful abuse because guests have a profile row flagged via `onboarded_at is null` — Edge Functions additionally reject writes from anonymous sessions. Public read works untouched.

---

## 5. Triggers & Scheduled Jobs

| Trigger | Effect |
|---|---|
| `on auth.users insert` | create `profiles` + `user_settings` rows |
| counters | `post_votes`→`posts.upvotes/downvotes`, `comments`→`*.comments_count`, `follows`→`followers_count`, `resource_ratings`→`avg_rating`, `poll_votes`→`poll_options.votes`, `group_members`→`members_count`, etc. |
| `messages insert` | bump `conversations.last_message_at` |
| `updated_at` | generic `moddatetime` trigger on mutable tables |

| pg_cron job | Schedule | Effect |
|---|---|---|
| `recompute_hot_scores` | */15 min | posts.hot_score, resources.trending_score (Reddit-style time decay) |
| `expire_listings` | hourly | `active` → `expired` past `expires_at` |
| `streak_check` | hourly (per-timezone bucket) | reset/freeze streaks; enqueue streak-saver pushes |
| `leaderboard_snapshot` | weekly | materialize weekly XP leaderboards |
| `cleanup_ai_usage` | daily | roll up + prune old usage rows |

---

## 6. Storage Buckets

| Bucket | Public | Size limit | MIME allowlist | Path convention & policy |
|---|---|---|---|---|
| `avatars` | ✅ public | 2 MB | image/* | `{userId}/avatar.webp` — owner write |
| `covers` | ✅ public | 4 MB | image/* | `{userId}/cover.webp` — owner write |
| `resources` | 🔒 private | 50 MB | pdf, pptx, docx, images | `{userId}/{resourceId}/{file}` — owner write; read via signed URL after `resources` row is `published` (Edge Fn issues URL) |
| `resource-thumbs` | ✅ public | 500 KB | image/webp | generated by `process-upload` fn |
| `post-media` | ✅ public | 20 MB img / 100 MB video | image/*, video/mp4 | `{userId}/{postId}/{n}.webp` — owner write |
| `listing-images` | ✅ public | 5 MB | image/* | `{userId}/{listingId}/{n}.webp` — owner write |
| `chat-files` | 🔒 private | 25 MB | pdf, docx, pptx, images, zip | `{groupId}/{messageId}/{file}` — group-member read (storage policy calls `is_group_member`) |
| `ai-uploads` | 🔒 private | 30 MB | pdf, pptx, docx, images | `{userId}/{documentId}/{file}` — owner only |
| `resumes` | 🔒 private | 10 MB | pdf | `{userId}/{resumeId}.pdf` — owner + job poster (via signed URL on application view) |
| `event-covers` | ✅ public | 5 MB | image/* | organizer write |

Storage RLS example (private bucket, owner-scoped):

```sql
create policy "ai uploads owner"
  on storage.objects for all
  using (bucket_id = 'ai-uploads' and (storage.foldername(name))[1] = auth_uid()::text)
  with check (bucket_id = 'ai-uploads' and (storage.foldername(name))[1] = auth_uid()::text);
```

All client image uploads are compressed & converted to WebP on-device before upload (see Performance doc).
