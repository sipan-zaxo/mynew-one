-- UniHub — combined schema + seed (migrations 00001-00012 + seeds)
-- FRESH projects only: paste into Supabase SQL Editor and Run.
-- Existing projects: paste only the migration files you have not run yet.

-- ===== migrations/00001_extensions_and_helpers.sql =====
-- UniHub 00001 — extensions & shared helpers
-- Source of truth for schema is this migrations folder (docs/03-database-schema.md).

create extension if not exists pgcrypto;
create extension if not exists pg_trgm;
create extension if not exists vector;
create extension if not exists moddatetime schema extensions;

-- Current user id shorthand used across RLS policies.
create or replace function public.auth_uid()
returns uuid
language sql stable
as $$ select auth.uid() $$;

-- ===== migrations/00002_academic_structure.sql =====
-- UniHub 00002 — geography & academic structure
-- countries → universities → colleges → departments → subjects, plus interests.
-- All name columns are jsonb i18n maps: {"en": "...", "ckb": "...", "ar": "..."}.

create table public.countries (
  id    smallint primary key generated always as identity,
  code  text not null unique,
  name  jsonb not null
);

create table public.universities (
  id          uuid primary key default gen_random_uuid(),
  country_id  smallint not null references public.countries(id),
  name        jsonb not null,
  slug        text not null unique,
  city        text not null,
  logo_url    text,
  is_active   boolean not null default true,
  created_at  timestamptz not null default now()
);

create table public.colleges (
  id            uuid primary key default gen_random_uuid(),
  university_id uuid not null references public.universities(id) on delete cascade,
  name          jsonb not null
);

create table public.departments (
  id         uuid primary key default gen_random_uuid(),
  college_id uuid not null references public.colleges(id) on delete cascade,
  name       jsonb not null,
  stages     smallint not null default 4
);

create table public.subjects (
  id            uuid primary key default gen_random_uuid(),
  department_id uuid not null references public.departments(id) on delete cascade,
  name          jsonb not null,
  stage         smallint not null,
  semester      smallint
);

create table public.interests (
  id    smallint primary key generated always as identity,
  slug  text not null unique,
  name  jsonb not null,
  icon  text not null
);

create index on public.universities (country_id) where is_active;
create index on public.colleges (university_id);
create index on public.departments (college_id);
create index on public.subjects (department_id, stage);

-- Reference data: world-readable, admin-written (service role only — no write policies).
alter table public.countries    enable row level security;
alter table public.universities enable row level security;
alter table public.colleges     enable row level security;
alter table public.departments  enable row level security;
alter table public.subjects     enable row level security;
alter table public.interests    enable row level security;

create policy "read countries"    on public.countries    for select using (true);
create policy "read universities" on public.universities for select using (is_active);
create policy "read colleges"     on public.colleges     for select using (true);
create policy "read departments"  on public.departments  for select using (true);
create policy "read subjects"     on public.subjects     for select using (true);
create policy "read interests"    on public.interests    for select using (true);

-- ===== migrations/00003_profiles.sql =====
-- UniHub 00003 — profiles, settings, interests, follows, blocks, devices

create table public.profiles (
  id             uuid primary key references auth.users(id) on delete cascade,
  username       text not null unique check (username ~ '^[a-z0-9_]{3,20}$'),
  full_name      text not null,
  avatar_url     text,
  cover_url      text,
  bio            text check (char_length(bio) <= 300),
  university_id  uuid references public.universities(id),
  department_id  uuid references public.departments(id),
  stage          smallint,
  skills         text[] not null default '{}',
  portfolio_url  text,
  role           text not null default 'student'
                 check (role in ('student','tutor','organizer','moderator','admin')),
  -- gamification: written only by service role (Edge Functions)
  xp             integer not null default 0,
  level          smallint not null default 1,
  streak_current smallint not null default 0,
  streak_longest smallint not null default 0,
  streak_freezes smallint not null default 0,
  last_active_date date,
  -- denormalized counters, trigger-maintained
  followers_count integer not null default 0,
  following_count integer not null default 0,
  uploads_count   integer not null default 0,
  is_verified    boolean not null default false,
  onboarded_at   timestamptz,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);

create trigger profiles_updated_at
  before update on public.profiles
  for each row execute function extensions.moddatetime(updated_at);

create table public.user_settings (
  user_id            uuid primary key references public.profiles(id) on delete cascade,
  language           text not null default 'en' check (language in ('en','ckb','kmr','ar')),
  theme              text not null default 'system' check (theme in ('system','light','dark')),
  notif_prefs        jsonb not null default '{}',
  profile_visibility text not null default 'public'
                     check (profile_visibility in ('public','university','private')),
  dm_permission      text not null default 'everyone'
                     check (dm_permission in ('everyone','following','nobody')),
  leaderboard_optout boolean not null default false
);

create table public.user_interests (
  user_id     uuid references public.profiles(id) on delete cascade,
  interest_id smallint references public.interests(id) on delete cascade,
  primary key (user_id, interest_id)
);

create table public.follows (
  follower_id  uuid references public.profiles(id) on delete cascade,
  following_id uuid references public.profiles(id) on delete cascade,
  created_at   timestamptz not null default now(),
  primary key (follower_id, following_id),
  check (follower_id <> following_id)
);

create table public.blocks (
  blocker_id uuid references public.profiles(id) on delete cascade,
  blocked_id uuid references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id)
);

create table public.devices (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references public.profiles(id) on delete cascade,
  expo_token text not null unique,
  platform   text not null check (platform in ('ios','android')),
  updated_at timestamptz not null default now()
);

create index on public.profiles (university_id, department_id);
create index profiles_username_trgm on public.profiles using gin (username gin_trgm_ops);
create index profiles_fullname_trgm on public.profiles using gin (full_name gin_trgm_ops);
create index on public.follows (following_id);
create index on public.devices (user_id);

-- Blocked-either-way check used by social policies.
create or replace function public.is_blocked(a uuid, b uuid)
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (
    select 1 from public.blocks
    where (blocker_id = a and blocked_id = b) or (blocker_id = b and blocked_id = a)
  );
$$;

-- Auto-provision profile + settings on signup. Username derives from email local
-- part; collisions get a random suffix. Anonymous (guest) users get no profile —
-- they create one on account conversion.
create or replace function public.handle_new_user()
returns trigger
language plpgsql security definer set search_path = public
as $$
declare
  base_username text;
  final_username text;
begin
  if new.is_anonymous then
    return new;
  end if;

  base_username := lower(regexp_replace(split_part(coalesce(new.email, 'student'), '@', 1), '[^a-z0-9_]', '', 'g'));
  base_username := left(coalesce(nullif(base_username, ''), 'student'), 16);
  final_username := base_username;

  while exists (select 1 from public.profiles where username = final_username) loop
    final_username := left(base_username, 12) || '_' || substr(encode(gen_random_bytes(3), 'hex'), 1, 4);
  end loop;

  insert into public.profiles (id, username, full_name)
  values (new.id, final_username, coalesce(new.raw_user_meta_data->>'full_name', final_username));

  insert into public.user_settings (user_id) values (new.id);
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Follower counter maintenance.
create or replace function public.sync_follow_counts()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  if tg_op = 'INSERT' then
    update public.profiles set followers_count = followers_count + 1 where id = new.following_id;
    update public.profiles set following_count = following_count + 1 where id = new.follower_id;
    return new;
  elsif tg_op = 'DELETE' then
    update public.profiles set followers_count = greatest(followers_count - 1, 0) where id = old.following_id;
    update public.profiles set following_count = greatest(following_count - 1, 0) where id = old.follower_id;
    return old;
  end if;
  return null;
end;
$$;

create trigger follows_counter
  after insert or delete on public.follows
  for each row execute function public.sync_follow_counts();

-- ── RLS ──────────────────────────────────────────────────────────────────────
alter table public.profiles       enable row level security;
alter table public.user_settings  enable row level security;
alter table public.user_interests enable row level security;
alter table public.follows        enable row level security;
alter table public.blocks         enable row level security;
alter table public.devices        enable row level security;

-- Visibility: self always; others unless blocked, honoring profile_visibility.
create policy "profiles visible" on public.profiles for select using (
  id = auth_uid()
  or (
    not public.is_blocked(id, auth_uid())
    and coalesce(
      (select s.profile_visibility from public.user_settings s where s.user_id = profiles.id),
      'public'
    ) <> 'private'
    and (
      coalesce(
        (select s.profile_visibility from public.user_settings s where s.user_id = profiles.id),
        'public'
      ) = 'public'
      or university_id = (select p.university_id from public.profiles p where p.id = auth_uid())
    )
  )
);

create policy "update own profile" on public.profiles for update
  using (id = auth_uid())
  with check (
    id = auth_uid()
    -- server-authoritative fields must not change through PostgREST
    and xp = (select xp from public.profiles where id = auth_uid())
    and level = (select level from public.profiles where id = auth_uid())
    and role = (select role from public.profiles where id = auth_uid())
    and is_verified = (select is_verified from public.profiles where id = auth_uid())
  );

create policy "own settings"  on public.user_settings  for all
  using (user_id = auth_uid()) with check (user_id = auth_uid());
create policy "own interests" on public.user_interests for all
  using (user_id = auth_uid()) with check (user_id = auth_uid());

create policy "read follows"   on public.follows for select using (true);
create policy "follow"         on public.follows for insert
  with check (follower_id = auth_uid() and not public.is_blocked(follower_id, following_id));
create policy "unfollow"       on public.follows for delete using (follower_id = auth_uid());

create policy "own blocks"     on public.blocks for all
  using (blocker_id = auth_uid()) with check (blocker_id = auth_uid());

create policy "own devices"    on public.devices for all
  using (user_id = auth_uid()) with check (user_id = auth_uid());

-- ===== migrations/00004_storage_avatars.sql =====
-- UniHub 00004 — avatar storage bucket
-- Public read; each user writes only inside their own {userId}/ folder.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avatars', 'avatars', true, 2097152, array['image/jpeg','image/png','image/webp'])
on conflict (id) do nothing;

create policy "avatars public read"
  on storage.objects for select
  using (bucket_id = 'avatars');

create policy "avatars owner write"
  on storage.objects for insert
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);

create policy "avatars owner update"
  on storage.objects for update
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text)
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);

create policy "avatars owner delete"
  on storage.objects for delete
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);

-- ===== migrations/00005_resources.sql =====
-- UniHub 00005 — resources (library + notes), social layer, storage
-- docs/03-database-schema.md §2.3. Phase 2 note: status defaults to 'published'
-- (client never writes it); moderation flips the default to 'pending' when the
-- moderation Edge Function lands.

create table public.resources (
  id            uuid primary key default gen_random_uuid(),
  uploader_id   uuid not null references public.profiles(id),
  type          text not null check (type in ('book','slides','research','lab_manual','note','past_exam')),
  title         text not null check (char_length(title) between 3 and 200),
  description   text check (char_length(description) <= 2000),
  subject_id    uuid references public.subjects(id),
  department_id uuid references public.departments(id),
  university_id uuid references public.universities(id),
  stage         smallint,
  language      text not null default 'en' check (language in ('en','ckb','kmr','ar')),
  year          smallint check (year between 1990 and 2100),
  file_path     text not null,
  file_type     text not null check (file_type in ('pdf','pptx','docx','image')),
  file_size     integer not null check (file_size > 0),
  page_count    smallint,
  thumbnail_path text,
  status        text not null default 'published'
                check (status in ('pending','published','rejected','removed')),
  avg_rating    numeric(2,1) not null default 0,
  ratings_count integer not null default 0,
  downloads_count integer not null default 0,
  likes_count   integer not null default 0,
  comments_count integer not null default 0,
  trending_score numeric not null default 0,
  search_tsv    tsvector generated always as
                (to_tsvector('simple', title || ' ' || coalesce(description, ''))) stored,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

create trigger resources_updated_at
  before update on public.resources
  for each row execute function extensions.moddatetime(updated_at);

create table public.resource_ratings (
  resource_id uuid references public.resources(id) on delete cascade,
  user_id     uuid references public.profiles(id) on delete cascade,
  stars       smallint not null check (stars between 1 and 5),
  created_at  timestamptz not null default now(),
  primary key (resource_id, user_id)
);

create table public.resource_likes (
  resource_id uuid references public.resources(id) on delete cascade,
  user_id     uuid references public.profiles(id) on delete cascade,
  created_at  timestamptz not null default now(),
  primary key (resource_id, user_id)
);

create table public.downloads (
  resource_id uuid references public.resources(id) on delete cascade,
  user_id     uuid references public.profiles(id) on delete cascade,
  created_at  timestamptz not null default now(),
  primary key (resource_id, user_id)
);

-- Polymorphic bookmarks — resources now; posts/listings/jobs/events reuse it later.
create table public.bookmarks (
  user_id     uuid references public.profiles(id) on delete cascade,
  entity_type text not null check (entity_type in ('resource','post','listing','job','event','tutor')),
  entity_id   uuid not null,
  created_at  timestamptz not null default now(),
  primary key (user_id, entity_type, entity_id)
);

-- Polymorphic comments — resources now; posts/events reuse it later.
create table public.comments (
  id           uuid primary key default gen_random_uuid(),
  author_id    uuid not null references public.profiles(id),
  entity_type  text not null check (entity_type in ('resource','post','event')),
  entity_id    uuid not null,
  parent_id    uuid references public.comments(id) on delete cascade,
  body         text not null check (char_length(body) between 1 and 5000),
  likes_count  integer not null default 0,
  is_accepted  boolean not null default false,
  deleted_at   timestamptz,
  created_at   timestamptz not null default now()
);

create table public.comment_likes (
  comment_id uuid references public.comments(id) on delete cascade,
  user_id    uuid references public.profiles(id) on delete cascade,
  primary key (comment_id, user_id)
);

-- ── Indexes (hot paths from docs/03 §3) ─────────────────────────────────────
create index on public.resources (department_id, type, status, created_at desc);
create index on public.resources (uploader_id, created_at desc);
create index on public.resources (status, trending_score desc);
create index on public.resources (status, downloads_count desc);
create index resources_search on public.resources using gin (search_tsv);
create index on public.comments (entity_type, entity_id, created_at);
create index on public.comments (parent_id);
create index on public.bookmarks (user_id, entity_type, created_at desc);
create index on public.downloads (user_id, created_at desc);

-- ── Counter triggers ────────────────────────────────────────────────────────
create or replace function public.sync_resource_rating()
returns trigger language plpgsql security definer set search_path = public as $$
declare rid uuid;
begin
  rid := coalesce(new.resource_id, old.resource_id);
  update public.resources set
    ratings_count = (select count(*) from public.resource_ratings where resource_id = rid),
    avg_rating = coalesce((select round(avg(stars)::numeric, 1) from public.resource_ratings where resource_id = rid), 0)
  where id = rid;
  return null;
end $$;

create trigger resource_ratings_counter
  after insert or update or delete on public.resource_ratings
  for each row execute function public.sync_resource_rating();

create or replace function public.sync_resource_counter()
returns trigger language plpgsql security definer set search_path = public as $$
declare rid uuid; delta int;
begin
  rid := coalesce(new.resource_id, old.resource_id);
  delta := case when tg_op = 'INSERT' then 1 else -1 end;
  if tg_table_name = 'resource_likes' then
    update public.resources set likes_count = greatest(likes_count + delta, 0) where id = rid;
  elsif tg_table_name = 'downloads' then
    if tg_op = 'INSERT' then
      update public.resources set downloads_count = downloads_count + 1 where id = rid;
    end if;
  end if;
  return null;
end $$;

create trigger resource_likes_counter
  after insert or delete on public.resource_likes
  for each row execute function public.sync_resource_counter();
create trigger downloads_counter
  after insert or delete on public.downloads
  for each row execute function public.sync_resource_counter();

create or replace function public.sync_comment_counts()
returns trigger language plpgsql security definer set search_path = public as $$
declare et text; eid uuid; delta int;
begin
  et := coalesce(new.entity_type, old.entity_type);
  eid := coalesce(new.entity_id, old.entity_id);
  delta := case when tg_op = 'INSERT' then 1 else -1 end;
  if et = 'resource' then
    update public.resources set comments_count = greatest(comments_count + delta, 0) where id = eid;
  end if;
  return null;
end $$;

create trigger comments_counter
  after insert or delete on public.comments
  for each row execute function public.sync_comment_counts();

create or replace function public.sync_comment_likes()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  update public.comments
    set likes_count = greatest(likes_count + case when tg_op = 'INSERT' then 1 else -1 end, 0)
  where id = coalesce(new.comment_id, old.comment_id);
  return null;
end $$;

create trigger comment_likes_counter
  after insert or delete on public.comment_likes
  for each row execute function public.sync_comment_likes();

-- Uploads count on profile
create or replace function public.sync_uploads_count()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  update public.profiles
    set uploads_count = greatest(uploads_count + case when tg_op = 'INSERT' then 1 else -1 end, 0)
  where id = coalesce(new.uploader_id, old.uploader_id);
  return null;
end $$;

create trigger resources_uploads_counter
  after insert or delete on public.resources
  for each row execute function public.sync_uploads_count();

-- ── RLS ─────────────────────────────────────────────────────────────────────
alter table public.resources        enable row level security;
alter table public.resource_ratings enable row level security;
alter table public.resource_likes   enable row level security;
alter table public.downloads        enable row level security;
alter table public.bookmarks        enable row level security;
alter table public.comments         enable row level security;
alter table public.comment_likes    enable row level security;

create policy "read published or own" on public.resources for select
  using (status = 'published' or uploader_id = auth_uid());

create policy "insert own" on public.resources for insert
  with check (
    uploader_id = auth_uid()
    -- guests (anonymous) cannot publish
    and exists (select 1 from public.profiles p where p.id = auth_uid() and p.onboarded_at is not null)
  );

create policy "update own metadata" on public.resources for update
  using (uploader_id = auth_uid())
  with check (uploader_id = auth_uid());

create policy "delete own" on public.resources for delete
  using (uploader_id = auth_uid());

create policy "read ratings"  on public.resource_ratings for select using (true);
create policy "rate self"     on public.resource_ratings for insert with check (user_id = auth_uid());
create policy "rerate self"   on public.resource_ratings for update
  using (user_id = auth_uid()) with check (user_id = auth_uid());
create policy "unrate self"   on public.resource_ratings for delete using (user_id = auth_uid());

create policy "read likes"    on public.resource_likes for select using (true);
create policy "like self"     on public.resource_likes for insert with check (user_id = auth_uid());
create policy "unlike self"   on public.resource_likes for delete using (user_id = auth_uid());

create policy "read own downloads" on public.downloads for select using (user_id = auth_uid());
create policy "download self"      on public.downloads for insert with check (user_id = auth_uid());

create policy "own bookmarks" on public.bookmarks for all
  using (user_id = auth_uid()) with check (user_id = auth_uid());

create policy "read comments" on public.comments for select using (deleted_at is null);
create policy "comment self"  on public.comments for insert
  with check (
    author_id = auth_uid()
    and exists (select 1 from public.profiles p where p.id = auth_uid() and p.onboarded_at is not null)
  );
create policy "soft-delete own comment" on public.comments for update
  using (author_id = auth_uid()) with check (author_id = auth_uid());

create policy "read comment likes" on public.comment_likes for select using (true);
create policy "clike self"   on public.comment_likes for insert with check (user_id = auth_uid());
create policy "cunlike self" on public.comment_likes for delete using (user_id = auth_uid());

-- ── Storage: private resources bucket ───────────────────────────────────────
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('resources', 'resources', false, 52428800, array[
  'application/pdf',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'image/jpeg','image/png','image/webp'
])
on conflict (id) do nothing;

create policy "resources owner write" on storage.objects for insert
  with check (bucket_id = 'resources' and (storage.foldername(name))[1] = auth.uid()::text);

create policy "resources owner delete" on storage.objects for delete
  using (bucket_id = 'resources' and (storage.foldername(name))[1] = auth.uid()::text);

-- Any signed-in user may read files of published resources (signed URLs still required).
create policy "resources read published" on storage.objects for select
  using (
    bucket_id = 'resources'
    and exists (
      select 1 from public.resources r
      where r.file_path = name and (r.status = 'published' or r.uploader_id = auth.uid())
    )
  );

-- ===== migrations/00006_fix_profiles_rls_recursion.sql =====
-- UniHub 00006 — fix "infinite recursion detected in policy" on profiles
--
-- 00003's profiles policies contained subqueries on profiles itself (and on
-- RLS-filtered user_settings), which makes Postgres reject EVERY select/update
-- of profiles. Fix:
--   1. security-definer helpers (owned by postgres → bypass RLS → no recursion,
--      and they read user_settings correctly instead of through the caller's RLS)
--   2. simple update policy; server-authoritative columns are now protected by
--      a BEFORE UPDATE trigger instead of policy column comparisons
--   3. counter trigger functions set a transaction-local bypass flag so they
--      can keep maintaining the protected counter columns

-- ── 1. Helpers ───────────────────────────────────────────────────────────────
create or replace function public.my_university_id()
returns uuid
language sql stable security definer set search_path = public
as $$ select university_id from public.profiles where id = auth.uid() $$;

create or replace function public.visibility_of(target uuid)
returns text
language sql stable security definer set search_path = public
as $$
  select coalesce(
    (select profile_visibility from public.user_settings where user_id = target),
    'public'
  )
$$;

-- ── 2. Recreate policies without self-references ────────────────────────────
drop policy if exists "profiles visible" on public.profiles;
create policy "profiles visible" on public.profiles for select using (
  id = auth_uid()
  or (
    not public.is_blocked(id, auth_uid())
    and public.visibility_of(id) <> 'private'
    and (
      public.visibility_of(id) = 'public'
      or university_id = public.my_university_id()
    )
  )
);

drop policy if exists "update own profile" on public.profiles;
create policy "update own profile" on public.profiles for update
  using (id = auth_uid())
  with check (id = auth_uid());

-- ── 3. Guard trigger for server-authoritative columns ───────────────────────
create or replace function public.protect_profile_fields()
returns trigger
language plpgsql
as $$
begin
  -- Counter triggers set this transaction-local flag; Edge Functions use the
  -- service role, which PostgREST reports via auth.role().
  if coalesce(current_setting('app.profile_guard_bypass', true), '') = 'on'
     or auth.role() = 'service_role' then
    return new;
  end if;
  new.xp              := old.xp;
  new.level           := old.level;
  new.streak_current  := old.streak_current;
  new.streak_longest  := old.streak_longest;
  new.streak_freezes  := old.streak_freezes;
  new.last_active_date := old.last_active_date;
  new.role            := old.role;
  new.is_verified     := old.is_verified;
  new.followers_count := old.followers_count;
  new.following_count := old.following_count;
  new.uploads_count   := old.uploads_count;
  return new;
end;
$$;

drop trigger if exists profiles_protect_fields on public.profiles;
create trigger profiles_protect_fields
  before update on public.profiles
  for each row execute function public.protect_profile_fields();

-- ── 4. Counter functions opt in to the bypass flag ──────────────────────────
create or replace function public.sync_follow_counts()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  perform set_config('app.profile_guard_bypass', 'on', true);
  if tg_op = 'INSERT' then
    update public.profiles set followers_count = followers_count + 1 where id = new.following_id;
    update public.profiles set following_count = following_count + 1 where id = new.follower_id;
  elsif tg_op = 'DELETE' then
    update public.profiles set followers_count = greatest(followers_count - 1, 0) where id = old.following_id;
    update public.profiles set following_count = greatest(following_count - 1, 0) where id = old.follower_id;
  end if;
  perform set_config('app.profile_guard_bypass', '', true);
  if tg_op = 'DELETE' then return old; end if;
  return new;
end;
$$;

create or replace function public.sync_uploads_count()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  perform set_config('app.profile_guard_bypass', 'on', true);
  update public.profiles
    set uploads_count = greatest(uploads_count + case when tg_op = 'INSERT' then 1 else -1 end, 0)
  where id = coalesce(new.uploader_id, old.uploader_id);
  perform set_config('app.profile_guard_bypass', '', true);
  return null;
end;
$$;

-- ===== migrations/00007_ai_chat.sql =====
-- UniHub 00007 — AI assistant: conversations, messages, usage metering
-- docs/07-ai-architecture.md. RAG tables (ai_documents/ai_chunks) arrive with
-- the document-upload increment. All tables owner-only (RLS pattern B);
-- ai_usage is written only by the Edge Function (service role).

create table public.ai_conversations (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null references public.profiles(id) on delete cascade,
  title           text not null default 'New chat',
  mode            text not null default 'chat'
                  check (mode in ('chat','summarize','flashcards','mcq','exam','translate',
                                  'rewrite','code','math','planner')),
  is_pinned       boolean not null default false,
  last_message_at timestamptz not null default now(),
  created_at      timestamptz not null default now()
);

create table public.ai_messages (
  id              uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.ai_conversations(id) on delete cascade,
  user_id         uuid not null references public.profiles(id) on delete cascade,
  role            text not null check (role in ('user','assistant','system')),
  content         text not null,
  tokens_in       integer,
  tokens_out      integer,
  created_at      timestamptz not null default now()
);

create table public.ai_usage (
  user_id  uuid references public.profiles(id) on delete cascade,
  day      date not null default current_date,
  messages integer not null default 0,
  tokens   integer not null default 0,
  primary key (user_id, day)
);

create index on public.ai_conversations (user_id, is_pinned desc, last_message_at desc);
create index on public.ai_messages (conversation_id, created_at);

alter table public.ai_conversations enable row level security;
alter table public.ai_messages      enable row level security;
alter table public.ai_usage         enable row level security;

-- Owner-only. Message/conversation INSERTS happen through the Edge Function
-- (service role) so quotas can't be bypassed, but reads/deletes are direct.
create policy "own conversations read"   on public.ai_conversations for select using (user_id = auth_uid());
create policy "own conversations update" on public.ai_conversations for update
  using (user_id = auth_uid()) with check (user_id = auth_uid());
create policy "own conversations delete" on public.ai_conversations for delete using (user_id = auth_uid());

create policy "own messages read" on public.ai_messages for select using (user_id = auth_uid());

create policy "own usage read" on public.ai_usage for select using (user_id = auth_uid());

-- Atomic per-day message counter, called by the ai-chat Edge Function
-- (service role) after each completed generation.
create or replace function public.increment_ai_usage(p_user uuid)
returns void
language sql security definer set search_path = public
as $$
  insert into public.ai_usage (user_id, day, messages)
  values (p_user, current_date, 1)
  on conflict (user_id, day)
  do update set messages = public.ai_usage.messages + 1;
$$;

revoke execute on function public.increment_ai_usage(uuid) from anon, authenticated;

-- ===== migrations/00008_ai_rag_study.sql =====
-- UniHub 00008 — RAG documents (pgvector) + study tools (decks/quizzes)
-- docs/07-ai-architecture.md §1,3,4. Documents are conversation-scoped;
-- chunks embed with gemini-embedding-001 @ 1536 dims. All inserts flow
-- through Edge Functions (service role); reads/reviews are direct under RLS.

create extension if not exists vector with schema extensions;

-- ── Documents ────────────────────────────────────────────────────────────────

create table public.ai_documents (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null references public.profiles(id) on delete cascade,
  conversation_id uuid references public.ai_conversations(id) on delete cascade,
  title           text not null,
  storage_path    text not null,
  mime_type       text not null,
  size_bytes      bigint not null default 0,
  page_count      integer not null default 0,
  chunk_count     integer not null default 0,
  status          text not null default 'processing'
                  check (status in ('processing','ready','failed')),
  error           text,
  created_at      timestamptz not null default now()
);

create table public.ai_chunks (
  id          bigint generated always as identity primary key,
  document_id uuid not null references public.ai_documents(id) on delete cascade,
  user_id     uuid not null references public.profiles(id) on delete cascade,
  chunk_index integer not null,
  page        integer,
  content     text not null,
  embedding   vector(1536) not null
);

create index on public.ai_documents (conversation_id, status);
create index on public.ai_documents (user_id, created_at desc);
create index on public.ai_chunks (document_id, chunk_index);
create index on public.ai_chunks using hnsw (embedding vector_cosine_ops);

alter table public.ai_documents enable row level security;
alter table public.ai_chunks    enable row level security;

-- Rows are created/updated only by Edge Functions (service role bypasses RLS).
create policy "own documents read"   on public.ai_documents for select using (user_id = auth_uid());
create policy "own documents delete" on public.ai_documents for delete using (user_id = auth_uid());
create policy "own chunks read"      on public.ai_chunks    for select using (user_id = auth_uid());

-- Top-k cosine retrieval for a conversation's ready documents.
-- Service-role only: takes p_user as a parameter, so callers must be trusted.
create or replace function public.match_ai_chunks(
  p_user uuid,
  p_conversation uuid,
  p_query vector(1536),
  p_count integer default 6
)
returns table (content text, page integer, document_title text, similarity real)
language sql stable
set search_path = public, extensions
as $$
  select c.content, c.page, d.title, (1 - (c.embedding <=> p_query))::real
  from public.ai_chunks c
  join public.ai_documents d on d.id = c.document_id
  where c.user_id = p_user
    and d.conversation_id = p_conversation
    and d.status = 'ready'
  order by c.embedding <=> p_query
  limit least(p_count, 12);
$$;

revoke execute on function public.match_ai_chunks(uuid, uuid, vector, integer) from anon, authenticated;

-- ── Upload quota (extends ai_usage from 00007) ───────────────────────────────

alter table public.ai_usage add column uploads integer not null default 0;

create or replace function public.increment_ai_upload(p_user uuid)
returns void
language sql security definer set search_path = public
as $$
  insert into public.ai_usage (user_id, day, uploads)
  values (p_user, current_date, 1)
  on conflict (user_id, day)
  do update set uploads = public.ai_usage.uploads + 1;
$$;

revoke execute on function public.increment_ai_upload(uuid) from anon, authenticated;

-- ── Flashcard decks (SM-2 scheduling lives on the card) ─────────────────────

create table public.ai_decks (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references public.profiles(id) on delete cascade,
  title      text not null,
  card_count integer not null default 0,
  created_at timestamptz not null default now()
);

create table public.ai_cards (
  id            uuid primary key default gen_random_uuid(),
  deck_id       uuid not null references public.ai_decks(id) on delete cascade,
  user_id       uuid not null references public.profiles(id) on delete cascade,
  front         text not null,
  back          text not null,
  -- SM-2 state, updated by the owner from the review screen
  ease          real not null default 2.5,
  interval_days real not null default 0,
  reps          integer not null default 0,
  lapses        integer not null default 0,
  due_at        timestamptz not null default now(),
  created_at    timestamptz not null default now()
);

create table public.ai_quizzes (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null references public.profiles(id) on delete cascade,
  title          text not null,
  -- [{question, options: [4 strings], answerIndex, explanation}]
  questions      jsonb not null,
  question_count integer not null default 0,
  last_score     integer,
  created_at     timestamptz not null default now()
);

create index on public.ai_decks (user_id, created_at desc);
create index on public.ai_cards (deck_id, due_at);
create index on public.ai_quizzes (user_id, created_at desc);

alter table public.ai_decks   enable row level security;
alter table public.ai_cards   enable row level security;
alter table public.ai_quizzes enable row level security;

-- Generation inserts via service role; owners read, review (update), delete.
create policy "own decks read"    on public.ai_decks for select using (user_id = auth_uid());
create policy "own decks update"  on public.ai_decks for update
  using (user_id = auth_uid()) with check (user_id = auth_uid());
create policy "own decks delete"  on public.ai_decks for delete using (user_id = auth_uid());

create policy "own cards read"    on public.ai_cards for select using (user_id = auth_uid());
create policy "own cards update"  on public.ai_cards for update
  using (user_id = auth_uid()) with check (user_id = auth_uid());
create policy "own cards delete"  on public.ai_cards for delete using (user_id = auth_uid());

create policy "own quizzes read"   on public.ai_quizzes for select using (user_id = auth_uid());
create policy "own quizzes update" on public.ai_quizzes for update
  using (user_id = auth_uid()) with check (user_id = auth_uid());
create policy "own quizzes delete" on public.ai_quizzes for delete using (user_id = auth_uid());

-- Denormalized card_count (counter trigger, not runtime COUNT)
create or replace function public.sync_deck_card_count()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    update public.ai_decks set card_count = card_count + 1 where id = new.deck_id;
    return new;
  elsif tg_op = 'DELETE' then
    update public.ai_decks set card_count = greatest(card_count - 1, 0) where id = old.deck_id;
    return old;
  end if;
  return null;
end;
$$;

create trigger trg_ai_cards_count
  after insert or delete on public.ai_cards
  for each row execute function public.sync_deck_card_count();

-- ── Private uploads bucket ───────────────────────────────────────────────────

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('ai-uploads', 'ai-uploads', false, 20971520, array[
  'application/pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'text/plain', 'text/markdown',
  'image/jpeg', 'image/png', 'image/webp'
])
on conflict (id) do nothing;

create policy "ai-uploads owner write"
  on storage.objects for insert
  with check (bucket_id = 'ai-uploads' and (storage.foldername(name))[1] = auth.uid()::text);

create policy "ai-uploads owner read"
  on storage.objects for select
  using (bucket_id = 'ai-uploads' and (storage.foldername(name))[1] = auth.uid()::text);

create policy "ai-uploads owner delete"
  on storage.objects for delete
  using (bucket_id = 'ai-uploads' and (storage.foldername(name))[1] = auth.uid()::text);

-- ===== migrations/00009_community.sql =====
-- UniHub 00009 — Community: communities, posts, votes, polls, reports
-- docs/03-database-schema.md §2.4, §2.13. Comments reuse the polymorphic
-- comments table from 00005 (entity_type 'post' + is_accepted for Q&A).
-- Counter columns are trigger-maintained and protected with column-level
-- grants (clients may update only title/body/status on their own posts).
-- hot_score uses Reddit's formula — it depends on created_at, not now(),
-- so the vote trigger keeps it correct without any cron.

-- Signed-in, non-guest check used by all community write policies.
create or replace function public.is_full_user()
returns boolean
language sql stable
as $$
  select auth.uid() is not null
     and not coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false)
$$;

-- ── Tables ───────────────────────────────────────────────────────────────────

create table public.communities (
  id            uuid primary key default gen_random_uuid(),
  slug          text not null unique,
  name          jsonb not null,
  description   jsonb,
  icon          text,                                -- emoji, v1
  university_id uuid references public.universities(id),  -- null = global
  members_count integer not null default 0,
  created_by    uuid references public.profiles(id),
  created_at    timestamptz not null default now()
);

create table public.community_members (
  community_id uuid references public.communities(id) on delete cascade,
  user_id      uuid references public.profiles(id) on delete cascade,
  role         text not null default 'member' check (role in ('member','moderator','owner')),
  joined_at    timestamptz not null default now(),
  primary key (community_id, user_id)
);

create table public.posts (
  id             uuid primary key default gen_random_uuid(),
  community_id   uuid not null references public.communities(id) on delete cascade,
  author_id      uuid not null references public.profiles(id),
  type           text not null check (type in ('text','image','question','poll')),
  title          text not null check (char_length(title) between 3 and 300),
  body           text check (char_length(body) <= 20000),
  is_answered    boolean not null default false,
  poll_ends_at   timestamptz,
  upvotes        integer not null default 0,
  downvotes      integer not null default 0,
  comments_count integer not null default 0,
  hot_score      numeric not null default 0,
  status         text not null default 'published'
                 check (status in ('published','removed','pending_review')),
  search_tsv     tsvector generated always as
                 (to_tsvector('simple', coalesce(title,'') || ' ' || coalesce(body,''))) stored,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);

create table public.post_media (
  id       uuid primary key default gen_random_uuid(),
  post_id  uuid not null references public.posts(id) on delete cascade,
  kind     text not null default 'image' check (kind in ('image')),
  path     text not null,
  width    integer,
  height   integer,
  position smallint not null default 0
);

create table public.poll_options (
  id       uuid primary key default gen_random_uuid(),
  post_id  uuid not null references public.posts(id) on delete cascade,
  label    text not null check (char_length(label) between 1 and 100),
  votes    integer not null default 0,
  position smallint not null default 0
);

create table public.poll_votes (
  post_id   uuid references public.posts(id) on delete cascade,
  option_id uuid not null references public.poll_options(id) on delete cascade,
  user_id   uuid references public.profiles(id) on delete cascade,
  primary key (post_id, user_id)                       -- one vote per poll
);

create table public.post_votes (
  post_id    uuid references public.posts(id) on delete cascade,
  user_id    uuid references public.profiles(id) on delete cascade,
  value      smallint not null check (value in (-1, 1)),
  created_at timestamptz not null default now(),
  primary key (post_id, user_id)
);

create table public.reports (
  id          uuid primary key default gen_random_uuid(),
  reporter_id uuid not null references public.profiles(id),
  entity_type text not null check (entity_type in ('post','comment','resource','listing','profile','message')),
  entity_id   uuid not null,
  reason      text not null check (reason in ('spam','harassment','inappropriate','copyright','scam','other')),
  detail      text check (char_length(detail) <= 1000),
  status      text not null default 'open' check (status in ('open','actioned','dismissed')),
  created_at  timestamptz not null default now()
);

-- Allow post comments to count via the polymorphic comments table (00005).
create or replace function public.sync_comment_counts()
returns trigger language plpgsql security definer set search_path = public as $$
declare et text; eid uuid; delta int;
begin
  et := coalesce(new.entity_type, old.entity_type);
  eid := coalesce(new.entity_id, old.entity_id);
  delta := case when tg_op = 'INSERT' then 1 else -1 end;
  if et = 'resource' then
    update public.resources set comments_count = greatest(comments_count + delta, 0) where id = eid;
  elsif et = 'post' then
    update public.posts set comments_count = greatest(comments_count + delta, 0) where id = eid;
  end if;
  return null;
end $$;

-- ── Indexes ──────────────────────────────────────────────────────────────────

create index on public.posts (community_id, status, created_at desc);
create index on public.posts (community_id, status, hot_score desc);
create index on public.posts (author_id, created_at desc);
create index on public.posts (status, hot_score desc);
create index posts_search on public.posts using gin (search_tsv);
create index on public.post_media (post_id, position);
create index on public.poll_options (post_id, position);
create index on public.community_members (user_id);

-- ── Counter + ranking triggers ───────────────────────────────────────────────

create or replace function public.sync_community_members()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  update public.communities
    set members_count = greatest(members_count + case when tg_op = 'INSERT' then 1 else -1 end, 0)
  where id = coalesce(new.community_id, old.community_id);
  return null;
end $$;

create trigger community_members_counter
  after insert or delete on public.community_members
  for each row execute function public.sync_community_members();

-- Reddit hot: sign * log10(max(|score|,1)) + age_epoch / 45000
create or replace function public.compute_hot_score(p_up int, p_down int, p_created timestamptz)
returns numeric language sql immutable as $$
  select (sign(p_up - p_down) * log(10, greatest(abs(p_up - p_down), 1))
          + extract(epoch from p_created) / 45000)::numeric
$$;

create or replace function public.sync_post_votes()
returns trigger language plpgsql security definer set search_path = public as $$
declare pid uuid; ups int; downs int;
begin
  pid := coalesce(new.post_id, old.post_id);
  select count(*) filter (where value = 1), count(*) filter (where value = -1)
    into ups, downs
  from public.post_votes where post_id = pid;
  update public.posts
    set upvotes = ups, downvotes = downs,
        hot_score = public.compute_hot_score(ups, downs, created_at)
  where id = pid;
  return null;
end $$;

create trigger post_votes_counter
  after insert or update or delete on public.post_votes
  for each row execute function public.sync_post_votes();

create or replace function public.sync_poll_votes()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.option_id is not null then
    update public.poll_options
      set votes = (select count(*) from public.poll_votes where option_id = new.option_id)
    where id = new.option_id;
  end if;
  if old.option_id is not null and (new.option_id is null or old.option_id <> new.option_id) then
    update public.poll_options
      set votes = (select count(*) from public.poll_votes where option_id = old.option_id)
    where id = old.option_id;
  end if;
  return null;
end $$;

create trigger poll_votes_counter
  after insert or update or delete on public.poll_votes
  for each row execute function public.sync_poll_votes();

-- Seed hot_score for fresh posts so New posts rank above old voted ones.
create or replace function public.init_post_hot_score()
returns trigger language plpgsql as $$
begin
  new.hot_score := public.compute_hot_score(0, 0, new.created_at);
  new.updated_at := now();
  return new;
end $$;

create trigger posts_init_hot_score
  before insert on public.posts
  for each row execute function public.init_post_hot_score();

-- ── Accepted answers (Q&A) ───────────────────────────────────────────────────
-- Only the question's author may accept; runs as definer because it updates a
-- comment they don't own.
create or replace function public.accept_answer(p_comment uuid, p_accept boolean default true)
returns void
language plpgsql security definer set search_path = public
as $$
declare v_post uuid; v_author uuid;
begin
  select c.entity_id into v_post
  from public.comments c
  where c.id = p_comment and c.entity_type = 'post';
  if v_post is null then raise exception 'comment not found'; end if;

  select p.author_id into v_author from public.posts p
  where p.id = v_post and p.type = 'question';
  if v_author is null or v_author <> auth.uid() then
    raise exception 'not allowed';
  end if;

  if p_accept then
    update public.comments set is_accepted = false
      where entity_type = 'post' and entity_id = v_post and is_accepted;
    update public.comments set is_accepted = true where id = p_comment;
    update public.posts set is_answered = true where id = v_post;
  else
    update public.comments set is_accepted = false where id = p_comment;
    update public.posts set is_answered = exists (
      select 1 from public.comments
      where entity_type = 'post' and entity_id = v_post and is_accepted
    ) where id = v_post;
  end if;
end $$;

revoke execute on function public.accept_answer(uuid, boolean) from anon;

-- ── RLS ──────────────────────────────────────────────────────────────────────

alter table public.communities       enable row level security;
alter table public.community_members enable row level security;
alter table public.posts             enable row level security;
alter table public.post_media        enable row level security;
alter table public.poll_options      enable row level security;
alter table public.poll_votes        enable row level security;
alter table public.post_votes        enable row level security;
alter table public.reports           enable row level security;

create policy "communities read" on public.communities for select using (true);

create policy "members read"  on public.community_members for select using (true);
create policy "join self"     on public.community_members for insert
  with check (user_id = auth_uid() and role = 'member' and public.is_full_user());
create policy "leave self"    on public.community_members for delete using (user_id = auth_uid());

-- Published posts are public; authors always see their own.
create policy "posts read" on public.posts for select
  using (status = 'published' or author_id = auth_uid());
create policy "posts insert" on public.posts for insert
  with check (
    author_id = auth_uid()
    and public.is_full_user()
    and status = 'published'
    and exists (select 1 from public.community_members m
                where m.community_id = posts.community_id and m.user_id = auth_uid())
  );
create policy "posts update own" on public.posts for update
  using (author_id = auth_uid())
  with check (author_id = auth_uid() and status in ('published','removed'));
create policy "posts delete own" on public.posts for delete using (author_id = auth_uid());

-- Counter/ranking columns are server-maintained: clients may only touch
-- title/body/status (RLS above still restricts to own rows), and may not
-- forge counters at insert either.
revoke update on public.posts from anon, authenticated;
grant update (title, body, status) on public.posts to authenticated;
revoke insert on public.posts from anon, authenticated;
grant insert (community_id, author_id, type, title, body, poll_ends_at)
  on public.posts to authenticated;

-- comments.is_accepted moves only through accept_answer(); authors keep
-- edit + soft-delete on their own comments (00005 policy still applies).
revoke update on public.comments from anon, authenticated;
grant update (body, deleted_at) on public.comments to authenticated;

create policy "media read" on public.post_media for select using (true);
create policy "media insert own post" on public.post_media for insert
  with check (exists (select 1 from public.posts p
                      where p.id = post_media.post_id and p.author_id = auth_uid()));
create policy "media delete own post" on public.post_media for delete
  using (exists (select 1 from public.posts p
                 where p.id = post_media.post_id and p.author_id = auth_uid()));

create policy "options read" on public.poll_options for select using (true);
create policy "options insert own post" on public.poll_options for insert
  with check (exists (select 1 from public.posts p
                      where p.id = poll_options.post_id and p.author_id = auth_uid()));

-- votes column is trigger-maintained
revoke update on public.poll_options from anon, authenticated;
revoke insert on public.poll_options from anon, authenticated;
grant insert (post_id, label, position) on public.poll_options to authenticated;

create policy "poll votes read own" on public.poll_votes for select using (user_id = auth_uid());
create policy "poll vote self" on public.poll_votes for insert
  with check (user_id = auth_uid() and public.is_full_user());
create policy "poll vote change" on public.poll_votes for update
  using (user_id = auth_uid()) with check (user_id = auth_uid());
create policy "poll vote remove" on public.poll_votes for delete using (user_id = auth_uid());

create policy "post votes read own" on public.post_votes for select using (user_id = auth_uid());
create policy "post vote self" on public.post_votes for insert
  with check (user_id = auth_uid() and public.is_full_user());
create policy "post vote change" on public.post_votes for update
  using (user_id = auth_uid()) with check (user_id = auth_uid());
create policy "post vote remove" on public.post_votes for delete using (user_id = auth_uid());

-- Reports are write-only for clients; review happens server-side later.
create policy "report insert" on public.reports for insert
  with check (reporter_id = auth_uid() and public.is_full_user());

-- ── Storage: public post images ──────────────────────────────────────────────

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('post-media', 'post-media', true, 5242880, array['image/jpeg','image/png','image/webp'])
on conflict (id) do nothing;

create policy "post-media public read"
  on storage.objects for select
  using (bucket_id = 'post-media');

create policy "post-media owner write"
  on storage.objects for insert
  with check (bucket_id = 'post-media' and (storage.foldername(name))[1] = auth.uid()::text);

create policy "post-media owner delete"
  on storage.objects for delete
  using (bucket_id = 'post-media' and (storage.foldername(name))[1] = auth.uid()::text);

-- ===== migrations/00010_groups_dms_notifications.sql =====
-- UniHub 00010 — Study Groups (realtime chat), DMs, notifications
-- docs/03-database-schema.md §2.5, §2.6, §2.13.
-- Membership policies use SECURITY DEFINER helpers — policies must never
-- subquery their own table (00006 recursion lesson).

-- ── Study groups ─────────────────────────────────────────────────────────────

create table public.groups (
  id            uuid primary key default gen_random_uuid(),
  name          text not null check (char_length(name) between 3 and 80),
  description   text check (char_length(description) <= 500),
  avatar_url    text,
  is_private    boolean not null default false,
  invite_code   text unique default encode(gen_random_bytes(6), 'hex'),
  university_id uuid references public.universities(id),
  members_count integer not null default 0,
  created_by    uuid not null references public.profiles(id),
  created_at    timestamptz not null default now()
);

create table public.group_members (
  group_id     uuid references public.groups(id) on delete cascade,
  user_id      uuid references public.profiles(id) on delete cascade,
  role         text not null default 'member' check (role in ('member','admin','owner')),
  last_read_at timestamptz not null default now(),
  joined_at    timestamptz not null default now(),
  primary key (group_id, user_id)
);

create table public.group_messages (
  id          uuid primary key default gen_random_uuid(),
  group_id    uuid not null references public.groups(id) on delete cascade,
  sender_id   uuid not null references public.profiles(id),
  kind        text not null default 'text'
              check (kind in ('text','image','file','announcement','system')),
  body        text check (char_length(body) <= 4000),
  file_path   text,
  file_name   text,
  file_size   integer,
  reply_to_id uuid references public.group_messages(id),
  reactions   jsonb not null default '{}',
  deleted_at  timestamptz,
  created_at  timestamptz not null default now()
);

create table public.group_events (
  id         uuid primary key default gen_random_uuid(),
  group_id   uuid not null references public.groups(id) on delete cascade,
  title      text not null check (char_length(title) between 3 and 120),
  starts_at  timestamptz not null,
  location   text check (char_length(location) <= 200),
  created_by uuid not null references public.profiles(id),
  created_at timestamptz not null default now()
);

-- ── DMs ──────────────────────────────────────────────────────────────────────

create table public.conversations (
  id              uuid primary key default gen_random_uuid(),
  kind            text not null default 'dm' check (kind in ('dm','marketplace')),
  listing_id      uuid,
  last_message_at timestamptz not null default now(),
  created_at      timestamptz not null default now()
);

create table public.conversation_participants (
  conversation_id uuid references public.conversations(id) on delete cascade,
  user_id         uuid references public.profiles(id) on delete cascade,
  last_read_at    timestamptz not null default now(),
  is_archived     boolean not null default false,
  primary key (conversation_id, user_id)
);

create table public.messages (
  id              uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  sender_id       uuid not null references public.profiles(id),
  body            text check (char_length(body) <= 4000),
  image_path      text,
  deleted_at      timestamptz,
  created_at      timestamptz not null default now()
);

-- ── Notifications ────────────────────────────────────────────────────────────

create table public.notifications (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references public.profiles(id) on delete cascade,
  type        text not null,
  actor_id    uuid references public.profiles(id),
  entity_type text,
  entity_id   uuid,
  title       text not null,
  body        text,
  data        jsonb not null default '{}',
  read_at     timestamptz,
  created_at  timestamptz not null default now()
);

-- ── Indexes ──────────────────────────────────────────────────────────────────

create index on public.groups (is_private, created_at desc);
create index groups_name_trgm on public.groups using gin (name gin_trgm_ops);
create index on public.group_members (user_id);
create index on public.group_messages (group_id, created_at desc);
create index on public.group_events (group_id, starts_at);
create index on public.messages (conversation_id, created_at desc);
create index on public.conversation_participants (user_id, is_archived);
create index on public.conversations (last_message_at desc);
create index on public.notifications (user_id, created_at desc);
create index on public.notifications (user_id, created_at desc) where read_at is null;

-- ── Helpers (security definer: no policy may subquery its own table) ─────────

create or replace function public.is_group_member(p_group uuid)
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (
    select 1 from public.group_members
    where group_id = p_group and user_id = auth.uid()
  )
$$;

create or replace function public.group_role(p_group uuid)
returns text
language sql stable security definer set search_path = public
as $$
  select role from public.group_members
  where group_id = p_group and user_id = auth.uid()
$$;

create or replace function public.is_conversation_participant(p_conversation uuid)
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (
    select 1 from public.conversation_participants
    where conversation_id = p_conversation and user_id = auth.uid()
  )
$$;

-- ── Triggers ─────────────────────────────────────────────────────────────────

-- Creator becomes owner automatically.
create or replace function public.add_group_owner()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.group_members (group_id, user_id, role)
  values (new.id, new.created_by, 'owner');
  return new;
end $$;

create trigger groups_add_owner
  after insert on public.groups
  for each row execute function public.add_group_owner();

create or replace function public.sync_group_members()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  update public.groups
    set members_count = greatest(members_count + case when tg_op = 'INSERT' then 1 else -1 end, 0)
  where id = coalesce(new.group_id, old.group_id);
  return null;
end $$;

create trigger group_members_counter
  after insert or delete on public.group_members
  for each row execute function public.sync_group_members();

create or replace function public.touch_conversation()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  update public.conversations set last_message_at = new.created_at where id = new.conversation_id;
  return null;
end $$;

create trigger messages_touch_conversation
  after insert on public.messages
  for each row execute function public.touch_conversation();

-- In-app notifications for the social loops that matter (server-generated).
create or replace function public.notify_on_comment()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_recipient uuid; v_type text; v_post_title text;
begin
  if new.entity_type <> 'post' then return null; end if;

  if new.parent_id is not null then
    select author_id into v_recipient from public.comments where id = new.parent_id;
    v_type := 'reply';
  else
    select author_id, title into v_recipient, v_post_title
      from public.posts where id = new.entity_id;
    v_type := 'comment';
  end if;

  if v_recipient is null or v_recipient = new.author_id then return null; end if;

  insert into public.notifications (user_id, type, actor_id, entity_type, entity_id, title, data)
  values (
    v_recipient, v_type, new.author_id, 'post', new.entity_id,
    case v_type when 'reply' then 'New reply to your comment' else 'New comment on your post' end,
    jsonb_build_object('postId', new.entity_id, 'commentId', new.id)
  );
  return null;
end $$;

create trigger comments_notify
  after insert on public.comments
  for each row execute function public.notify_on_comment();

create or replace function public.notify_on_follow()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.follower_id = new.following_id then return null; end if;
  insert into public.notifications (user_id, type, actor_id, entity_type, entity_id, title, data)
  values (new.following_id, 'follow', new.follower_id, 'profile', new.follower_id,
          'New follower', '{}');
  return null;
end $$;

create trigger follows_notify
  after insert on public.follows
  for each row execute function public.notify_on_follow();

-- accept_answer (00009) now also notifies the answer's author.
create or replace function public.accept_answer(p_comment uuid, p_accept boolean default true)
returns void
language plpgsql security definer set search_path = public
as $$
declare v_post uuid; v_author uuid; v_comment_author uuid;
begin
  select c.entity_id, c.author_id into v_post, v_comment_author
  from public.comments c
  where c.id = p_comment and c.entity_type = 'post';
  if v_post is null then raise exception 'comment not found'; end if;

  select p.author_id into v_author from public.posts p
  where p.id = v_post and p.type = 'question';
  if v_author is null or v_author <> auth.uid() then
    raise exception 'not allowed';
  end if;

  if p_accept then
    update public.comments set is_accepted = false
      where entity_type = 'post' and entity_id = v_post and is_accepted;
    update public.comments set is_accepted = true where id = p_comment;
    update public.posts set is_answered = true where id = v_post;
    if v_comment_author <> v_author then
      insert into public.notifications (user_id, type, actor_id, entity_type, entity_id, title, data)
      values (v_comment_author, 'accepted', v_author, 'post', v_post,
              'Your answer was accepted',
              jsonb_build_object('postId', v_post, 'commentId', p_comment));
    end if;
  else
    update public.comments set is_accepted = false where id = p_comment;
    update public.posts set is_answered = exists (
      select 1 from public.comments
      where entity_type = 'post' and entity_id = v_post and is_accepted
    ) where id = v_post;
  end if;
end $$;

-- ── RPCs ─────────────────────────────────────────────────────────────────────

-- Create a group (definer avoids the returning-vs-membership-trigger race
-- for private groups) — the groups_add_owner trigger makes the caller owner.
create or replace function public.create_group(
  p_name text,
  p_description text default null,
  p_is_private boolean default false
)
returns uuid
language plpgsql security definer set search_path = public
as $$
declare v_group uuid;
begin
  if auth.uid() is null or coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) then
    raise exception 'not allowed';
  end if;
  insert into public.groups (name, description, is_private, created_by)
  values (trim(p_name), nullif(trim(coalesce(p_description, '')), ''), p_is_private, auth.uid())
  returning id into v_group;
  return v_group;
end $$;

revoke execute on function public.create_group(text, text, boolean) from anon;

-- Join a private (or public) group via invite code.
create or replace function public.join_group_by_code(p_code text)
returns uuid
language plpgsql security definer set search_path = public
as $$
declare v_group uuid;
begin
  if auth.uid() is null or coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) then
    raise exception 'not allowed';
  end if;
  select id into v_group from public.groups where invite_code = lower(trim(p_code));
  if v_group is null then raise exception 'invalid code'; end if;
  insert into public.group_members (group_id, user_id)
  values (v_group, auth.uid())
  on conflict (group_id, user_id) do nothing;
  return v_group;
end $$;

revoke execute on function public.join_group_by_code(text) from anon;

-- Find or create the DM between me and another user (respects dm_permission).
create or replace function public.get_or_create_dm(p_other uuid)
returns uuid
language plpgsql security definer set search_path = public
as $$
declare v_conversation uuid; v_permission text;
begin
  if auth.uid() is null or coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) then
    raise exception 'not allowed';
  end if;
  if p_other = auth.uid() then raise exception 'invalid recipient'; end if;
  if not exists (select 1 from public.profiles where id = p_other) then
    raise exception 'user not found';
  end if;

  select dm_permission into v_permission from public.user_settings where user_id = p_other;
  if v_permission = 'nobody' then raise exception 'dms disabled';
  elsif v_permission = 'following' and not exists (
    select 1 from public.follows
    where follower_id = p_other and following_id = auth.uid()
  ) then
    raise exception 'dms restricted';
  end if;

  select c.id into v_conversation
  from public.conversations c
  join public.conversation_participants a on a.conversation_id = c.id and a.user_id = auth.uid()
  join public.conversation_participants b on b.conversation_id = c.id and b.user_id = p_other
  where c.kind = 'dm'
  limit 1;

  if v_conversation is null then
    insert into public.conversations (kind) values ('dm') returning id into v_conversation;
    insert into public.conversation_participants (conversation_id, user_id)
    values (v_conversation, auth.uid()), (v_conversation, p_other);
  end if;
  return v_conversation;
end $$;

revoke execute on function public.get_or_create_dm(uuid) from anon;

-- ── RLS ──────────────────────────────────────────────────────────────────────

alter table public.groups                    enable row level security;
alter table public.group_members             enable row level security;
alter table public.group_messages            enable row level security;
alter table public.group_events              enable row level security;
alter table public.conversations             enable row level security;
alter table public.conversation_participants enable row level security;
alter table public.messages                  enable row level security;
alter table public.notifications             enable row level security;

-- Groups: public ones are discoverable; private ones visible to members.
create policy "groups read" on public.groups for select
  using (not is_private or public.is_group_member(id));
create policy "groups create" on public.groups for insert
  with check (created_by = auth_uid() and public.is_full_user());
create policy "groups update by admins" on public.groups for update
  using (public.group_role(id) in ('owner','admin'))
  with check (public.group_role(id) in ('owner','admin'));
create policy "groups delete by owner" on public.groups for delete
  using (public.group_role(id) = 'owner');

-- members_count is trigger-maintained; invite_code regeneration is server-side.
revoke update on public.groups from anon, authenticated;
grant update (name, description, avatar_url, is_private) on public.groups to authenticated;

create policy "group members read" on public.group_members for select
  using (user_id = auth_uid() or public.is_group_member(group_id));
create policy "group join public" on public.group_members for insert
  with check (
    user_id = auth_uid() and role = 'member' and public.is_full_user()
    and exists (select 1 from public.groups g where g.id = group_members.group_id and not g.is_private)
  );
create policy "group leave" on public.group_members for delete using (user_id = auth_uid());
create policy "group member self update" on public.group_members for update
  using (user_id = auth_uid()) with check (user_id = auth_uid());

-- Only the read cursor is client-writable.
revoke update on public.group_members from anon, authenticated;
grant update (last_read_at) on public.group_members to authenticated;

create policy "group messages read" on public.group_messages for select
  using (public.is_group_member(group_id));
create policy "group messages send" on public.group_messages for insert
  with check (
    sender_id = auth_uid()
    and public.is_full_user()
    and public.is_group_member(group_id)
    and (kind in ('text','image','file')
         or (kind = 'announcement' and public.group_role(group_id) in ('owner','admin')))
  );
create policy "group messages soft delete own" on public.group_messages for update
  using (sender_id = auth_uid()) with check (sender_id = auth_uid());

revoke update on public.group_messages from anon, authenticated;
grant update (deleted_at) on public.group_messages to authenticated;

create policy "group events read" on public.group_events for select
  using (public.is_group_member(group_id));
create policy "group events create" on public.group_events for insert
  with check (created_by = auth_uid() and public.is_group_member(group_id) and public.is_full_user());
create policy "group events delete" on public.group_events for delete
  using (created_by = auth_uid() or public.group_role(group_id) in ('owner','admin'));

-- DMs
create policy "conversations read" on public.conversations for select
  using (public.is_conversation_participant(id));

create policy "participants read" on public.conversation_participants for select
  using (user_id = auth_uid() or public.is_conversation_participant(conversation_id));
create policy "participants self update" on public.conversation_participants for update
  using (user_id = auth_uid()) with check (user_id = auth_uid());

revoke update on public.conversation_participants from anon, authenticated;
grant update (last_read_at, is_archived) on public.conversation_participants to authenticated;

create policy "dm messages read" on public.messages for select
  using (public.is_conversation_participant(conversation_id));
create policy "dm messages send" on public.messages for insert
  with check (
    sender_id = auth_uid()
    and public.is_full_user()
    and public.is_conversation_participant(conversation_id)
  );
create policy "dm messages soft delete own" on public.messages for update
  using (sender_id = auth_uid()) with check (sender_id = auth_uid());

revoke update on public.messages from anon, authenticated;
grant update (deleted_at) on public.messages to authenticated;

-- Notifications: server-only inserts (triggers/functions); owner reads + marks read.
create policy "notifications read own" on public.notifications for select
  using (user_id = auth_uid());
create policy "notifications mark read" on public.notifications for update
  using (user_id = auth_uid()) with check (user_id = auth_uid());
create policy "notifications delete own" on public.notifications for delete
  using (user_id = auth_uid());

revoke update on public.notifications from anon, authenticated;
grant update (read_at) on public.notifications to authenticated;

-- ── Realtime ─────────────────────────────────────────────────────────────────
-- postgres_changes respects RLS, so members/participants only receive their rows.

alter publication supabase_realtime add table public.group_messages;
alter publication supabase_realtime add table public.messages;
alter publication supabase_realtime add table public.notifications;

-- ===== migrations/00011_marketplace.sql =====
-- UniHub 00011 — Marketplace: listings, images, favorites, seller chat
-- docs/03-database-schema.md §2.7. Favorites reuse the polymorphic bookmarks
-- table (00005); seller chat reuses DM conversations (00010) with
-- kind='marketplace' + listing_id. Counter columns are trigger-maintained
-- and locked with column-level grants (00009 pattern).

create table public.listings (
  id              uuid primary key default gen_random_uuid(),
  seller_id       uuid not null references public.profiles(id),
  category        text not null check (category in ('books','laptops','phones','furniture',
                    'calculators','room_rental','apartment_rental','services','other')),
  title           text not null check (char_length(title) between 3 and 120),
  description     text not null check (char_length(description) between 3 and 5000),
  price           numeric(12,0) not null check (price >= 0),
  currency        text not null default 'IQD' check (currency in ('IQD','USD')),
  is_negotiable   boolean not null default true,
  condition       text check (condition in ('new','like_new','good','fair')),
  city            text not null check (char_length(city) between 2 and 80),
  status          text not null default 'active'
                  check (status in ('active','sold','expired','removed')),
  favorites_count integer not null default 0,
  views_count     integer not null default 0,
  expires_at      timestamptz not null default now() + interval '30 days',
  search_tsv      tsvector generated always as
                  (to_tsvector('simple', title || ' ' || description)) stored,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

create trigger listings_updated_at
  before update on public.listings
  for each row execute function extensions.moddatetime(updated_at);

create table public.listing_images (
  id         uuid primary key default gen_random_uuid(),
  listing_id uuid not null references public.listings(id) on delete cascade,
  path       text not null,
  position   smallint not null default 0
);

-- Marketplace chats can now reference their listing.
alter table public.conversations
  add constraint conversations_listing_id_fkey
  foreign key (listing_id) references public.listings(id) on delete set null;

-- ── Indexes ──────────────────────────────────────────────────────────────────

create index on public.listings (status, category, created_at desc);
create index on public.listings (status, city, created_at desc);
create index on public.listings (seller_id, status);
create index listings_search on public.listings using gin (search_tsv);
create index on public.listing_images (listing_id, position);

-- ── Counters ─────────────────────────────────────────────────────────────────

-- bookmarks (00005) had no counter consumers until now.
create or replace function public.sync_listing_favorites()
returns trigger language plpgsql security definer set search_path = public as $$
declare et text;
begin
  et := coalesce(new.entity_type, old.entity_type);
  if et = 'listing' then
    update public.listings
      set favorites_count = greatest(
        favorites_count + case when tg_op = 'INSERT' then 1 else -1 end, 0)
    where id = coalesce(new.entity_id, old.entity_id);
  end if;
  return null;
end $$;

create trigger bookmarks_listing_counter
  after insert or delete on public.bookmarks
  for each row execute function public.sync_listing_favorites();

-- Lightweight view counter (no dedupe — analytics-grade, not billing-grade).
create or replace function public.increment_listing_views(p_listing uuid)
returns void
language sql security definer set search_path = public
as $$
  update public.listings set views_count = views_count + 1 where id = p_listing;
$$;

-- ── Seller chat ──────────────────────────────────────────────────────────────

create or replace function public.get_or_create_listing_chat(p_listing uuid)
returns uuid
language plpgsql security definer set search_path = public
as $$
declare v_seller uuid; v_conversation uuid;
begin
  if auth.uid() is null or coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) then
    raise exception 'not allowed';
  end if;
  select seller_id into v_seller from public.listings
  where id = p_listing and status in ('active','sold');
  if v_seller is null then raise exception 'listing not found'; end if;
  if v_seller = auth.uid() then raise exception 'own listing'; end if;

  select c.id into v_conversation
  from public.conversations c
  join public.conversation_participants a on a.conversation_id = c.id and a.user_id = auth.uid()
  join public.conversation_participants b on b.conversation_id = c.id and b.user_id = v_seller
  where c.listing_id = p_listing
  limit 1;

  if v_conversation is null then
    insert into public.conversations (kind, listing_id)
    values ('marketplace', p_listing)
    returning id into v_conversation;
    insert into public.conversation_participants (conversation_id, user_id)
    values (v_conversation, auth.uid()), (v_conversation, v_seller);
  end if;
  return v_conversation;
end $$;

revoke execute on function public.get_or_create_listing_chat(uuid) from anon;

-- ── RLS ──────────────────────────────────────────────────────────────────────

alter table public.listings       enable row level security;
alter table public.listing_images enable row level security;

create policy "listings read" on public.listings for select
  using (status in ('active','sold') or seller_id = auth_uid());
create policy "listings insert" on public.listings for insert
  with check (seller_id = auth_uid() and public.is_full_user() and status = 'active');
create policy "listings update own" on public.listings for update
  using (seller_id = auth_uid())
  with check (seller_id = auth_uid() and status in ('active','sold','removed'));
create policy "listings delete own" on public.listings for delete
  using (seller_id = auth_uid());

-- Counters/expiry are server-maintained.
revoke insert, update on public.listings from anon, authenticated;
grant insert (seller_id, category, title, description, price, currency,
              is_negotiable, condition, city)
  on public.listings to authenticated;
grant update (title, description, price, currency, is_negotiable, condition,
              city, status)
  on public.listings to authenticated;

create policy "listing images read" on public.listing_images for select using (true);
create policy "listing images insert own" on public.listing_images for insert
  with check (exists (select 1 from public.listings l
                      where l.id = listing_images.listing_id and l.seller_id = auth_uid()));
create policy "listing images delete own" on public.listing_images for delete
  using (exists (select 1 from public.listings l
                 where l.id = listing_images.listing_id and l.seller_id = auth_uid()));

-- ── Storage: public listing photos ───────────────────────────────────────────

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('listing-images', 'listing-images', true, 5242880,
        array['image/jpeg','image/png','image/webp'])
on conflict (id) do nothing;

create policy "listing-images public read"
  on storage.objects for select
  using (bucket_id = 'listing-images');

create policy "listing-images owner write"
  on storage.objects for insert
  with check (bucket_id = 'listing-images' and (storage.foldername(name))[1] = auth.uid()::text);

create policy "listing-images owner delete"
  on storage.objects for delete
  using (bucket_id = 'listing-images' and (storage.foldername(name))[1] = auth.uid()::text);

-- ===== migrations/00012_jobs_tutoring_events.sql =====
-- UniHub 00012 — Jobs, Tutoring, Events (docs/03 §2.8-2.10)
-- Counters are trigger-maintained + column-grant locked (00009 pattern).
-- Event tickets are issued/verified ONLY by the event-tickets Edge Function
-- (HMAC-signed codes) — client inserts into event_registrations are blocked.

-- ── Jobs ─────────────────────────────────────────────────────────────────────

create table public.companies (
  id          uuid primary key default gen_random_uuid(),
  name        text not null check (char_length(name) between 2 and 120),
  slug        text not null unique,
  logo_url    text,
  about       text check (char_length(about) <= 2000),
  website     text,
  city        text,
  is_verified boolean not null default false,
  created_by  uuid references public.profiles(id),
  created_at  timestamptz not null default now()
);

create table public.jobs (
  id                 uuid primary key default gen_random_uuid(),
  company_id         uuid not null references public.companies(id) on delete cascade,
  title              text not null check (char_length(title) between 3 and 150),
  description        text not null check (char_length(description) between 10 and 10000),
  type               text not null check (type in ('full_time','part_time','internship','remote','freelance')),
  city               text,
  salary_min         numeric,
  salary_max         numeric,
  salary_currency    text default 'IQD' check (salary_currency in ('IQD','USD')),
  department_ids     uuid[] not null default '{}',
  apply_url          text,
  status             text not null default 'open' check (status in ('open','closed','draft')),
  applications_count integer not null default 0,
  expires_at         timestamptz,
  search_tsv         tsvector generated always as
                     (to_tsvector('simple', title || ' ' || description)) stored,
  created_at         timestamptz not null default now()
);

create table public.resumes (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references public.profiles(id) on delete cascade,
  file_path  text not null,
  file_name  text not null,
  is_default boolean not null default false,
  created_at timestamptz not null default now()
);

-- resume_path is denormalized so the job poster's storage-read policy can
-- match the object path without joining through resumes at read time.
create table public.job_applications (
  id          uuid primary key default gen_random_uuid(),
  job_id      uuid not null references public.jobs(id) on delete cascade,
  user_id     uuid not null references public.profiles(id) on delete cascade,
  resume_id   uuid references public.resumes(id) on delete set null,
  resume_path text,
  cover_note  text check (char_length(cover_note) <= 2000),
  status      text not null default 'applied'
              check (status in ('applied','viewed','shortlisted','rejected','hired')),
  created_at  timestamptz not null default now(),
  unique (job_id, user_id)
);

-- ── Tutoring ─────────────────────────────────────────────────────────────────

create table public.tutor_profiles (
  user_id        uuid primary key references public.profiles(id) on delete cascade,
  headline       text not null check (char_length(headline) between 3 and 120),
  about          text check (char_length(about) <= 2000),
  hourly_rate    numeric(12,0) not null check (hourly_rate >= 0),
  currency       text not null default 'IQD' check (currency in ('IQD','USD')),
  mode           text not null default 'both' check (mode in ('online','in_person','both')),
  city           text,
  avg_rating     numeric(2,1) not null default 0,
  reviews_count  integer not null default 0,
  sessions_count integer not null default 0,
  is_active      boolean not null default true,
  created_at     timestamptz not null default now()
);

create table public.tutor_subjects (
  tutor_id   uuid references public.tutor_profiles(user_id) on delete cascade,
  subject_id uuid references public.subjects(id) on delete cascade,
  primary key (tutor_id, subject_id)
);

create table public.tutor_availability (
  id        uuid primary key default gen_random_uuid(),
  tutor_id  uuid not null references public.tutor_profiles(user_id) on delete cascade,
  weekday   smallint not null check (weekday between 0 and 6),
  start_min smallint not null,
  end_min   smallint not null,
  check (end_min > start_min)
);

create table public.bookings (
  id           uuid primary key default gen_random_uuid(),
  tutor_id     uuid not null references public.tutor_profiles(user_id),
  student_id   uuid not null references public.profiles(id),
  subject_id   uuid references public.subjects(id),
  starts_at    timestamptz not null,
  duration_min smallint not null default 60 check (duration_min between 30 and 240),
  note         text check (char_length(note) <= 1000),
  status       text not null default 'requested'
               check (status in ('requested','accepted','declined','cancelled','completed','no_show')),
  meeting_url  text,
  created_at   timestamptz not null default now()
);

create table public.tutor_reviews (
  booking_id uuid primary key references public.bookings(id),
  tutor_id   uuid not null references public.tutor_profiles(user_id) on delete cascade,
  student_id uuid not null references public.profiles(id),
  stars      smallint not null check (stars between 1 and 5),
  body       text check (char_length(body) <= 1000),
  created_at timestamptz not null default now()
);

-- ── Events ───────────────────────────────────────────────────────────────────

create table public.events (
  id                  uuid primary key default gen_random_uuid(),
  organizer_id        uuid not null references public.profiles(id),
  university_id       uuid references public.universities(id),
  type                text not null check (type in ('university','hackathon','seminar','competition','workshop')),
  title               text not null check (char_length(title) between 3 and 150),
  description         text not null check (char_length(description) between 10 and 10000),
  cover_path          text,
  venue               text not null check (char_length(venue) between 2 and 200),
  map_url             text,
  starts_at           timestamptz not null,
  ends_at             timestamptz,
  capacity            integer check (capacity > 0),
  registrations_count integer not null default 0,
  status              text not null default 'published'
                      check (status in ('draft','published','cancelled','completed')),
  created_at          timestamptz not null default now()
);

create table public.event_registrations (
  id            uuid primary key default gen_random_uuid(),
  event_id      uuid not null references public.events(id) on delete cascade,
  user_id       uuid not null references public.profiles(id) on delete cascade,
  ticket_code   text not null unique,
  checked_in_at timestamptz,
  created_at    timestamptz not null default now(),
  unique (event_id, user_id)
);

-- ── Indexes ──────────────────────────────────────────────────────────────────

create index on public.jobs (status, type, created_at desc);
create index jobs_search on public.jobs using gin (search_tsv);
create index on public.jobs (company_id);
create index on public.job_applications (job_id, created_at desc);
create index on public.job_applications (user_id, created_at desc);
create index on public.resumes (user_id, created_at desc);
create index on public.tutor_profiles (is_active, avg_rating desc);
create index on public.bookings (tutor_id, starts_at desc);
create index on public.bookings (student_id, starts_at desc);
create index on public.events (status, starts_at);
create index on public.event_registrations (user_id, created_at desc);

-- ── Counter / rating triggers ────────────────────────────────────────────────

create or replace function public.sync_job_applications()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  update public.jobs
    set applications_count = greatest(
      applications_count + case when tg_op = 'INSERT' then 1 else -1 end, 0)
  where id = coalesce(new.job_id, old.job_id);
  return null;
end $$;

create trigger job_applications_counter
  after insert or delete on public.job_applications
  for each row execute function public.sync_job_applications();

create or replace function public.sync_tutor_reviews()
returns trigger language plpgsql security definer set search_path = public as $$
declare tid uuid;
begin
  tid := coalesce(new.tutor_id, old.tutor_id);
  update public.tutor_profiles set
    reviews_count = (select count(*) from public.tutor_reviews where tutor_id = tid),
    avg_rating = coalesce((select round(avg(stars)::numeric, 1)
                           from public.tutor_reviews where tutor_id = tid), 0)
  where user_id = tid;
  return null;
end $$;

create trigger tutor_reviews_counter
  after insert or update or delete on public.tutor_reviews
  for each row execute function public.sync_tutor_reviews();

create or replace function public.sync_tutor_sessions()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.status = 'completed' and old.status <> 'completed' then
    update public.tutor_profiles set sessions_count = sessions_count + 1
    where user_id = new.tutor_id;
  end if;
  return null;
end $$;

create trigger bookings_sessions_counter
  after update on public.bookings
  for each row execute function public.sync_tutor_sessions();

create or replace function public.sync_event_registrations()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  update public.events
    set registrations_count = greatest(
      registrations_count + case when tg_op = 'INSERT' then 1 else -1 end, 0)
  where id = coalesce(new.event_id, old.event_id);
  return null;
end $$;

create trigger event_registrations_counter
  after insert or delete on public.event_registrations
  for each row execute function public.sync_event_registrations();

-- ── RLS ──────────────────────────────────────────────────────────────────────

alter table public.companies           enable row level security;
alter table public.jobs                enable row level security;
alter table public.resumes             enable row level security;
alter table public.job_applications    enable row level security;
alter table public.tutor_profiles      enable row level security;
alter table public.tutor_subjects      enable row level security;
alter table public.tutor_availability  enable row level security;
alter table public.bookings            enable row level security;
alter table public.tutor_reviews       enable row level security;
alter table public.events              enable row level security;
alter table public.event_registrations enable row level security;

-- Companies
create policy "companies read" on public.companies for select using (true);
create policy "companies create" on public.companies for insert
  with check (created_by = auth_uid() and public.is_full_user());
create policy "companies update own" on public.companies for update
  using (created_by = auth_uid()) with check (created_by = auth_uid());

revoke update on public.companies from anon, authenticated;
grant update (name, logo_url, about, website, city) on public.companies to authenticated;

-- Jobs
create policy "jobs read" on public.jobs for select
  using (status = 'open'
         or exists (select 1 from public.companies c
                    where c.id = jobs.company_id and c.created_by = auth_uid()));
create policy "jobs create" on public.jobs for insert
  with check (public.is_full_user()
              and exists (select 1 from public.companies c
                          where c.id = jobs.company_id and c.created_by = auth_uid()));
create policy "jobs update own" on public.jobs for update
  using (exists (select 1 from public.companies c
                 where c.id = jobs.company_id and c.created_by = auth_uid()));

revoke insert, update on public.jobs from anon, authenticated;
grant insert (company_id, title, description, type, city, salary_min, salary_max,
              salary_currency, department_ids, apply_url, expires_at)
  on public.jobs to authenticated;
grant update (title, description, type, city, salary_min, salary_max,
              salary_currency, apply_url, status, expires_at)
  on public.jobs to authenticated;

-- Resumes: strictly private to their owner
create policy "resumes own" on public.resumes for select using (user_id = auth_uid());
create policy "resumes insert" on public.resumes for insert
  with check (user_id = auth_uid() and public.is_full_user());
create policy "resumes delete" on public.resumes for delete using (user_id = auth_uid());

-- Applications: applicant + the job's poster can read; only poster moves status
create policy "applications read" on public.job_applications for select
  using (user_id = auth_uid()
         or exists (select 1 from public.jobs j join public.companies c on c.id = j.company_id
                    where j.id = job_applications.job_id and c.created_by = auth_uid()));
create policy "applications insert" on public.job_applications for insert
  with check (user_id = auth_uid() and public.is_full_user()
              and exists (select 1 from public.jobs j
                          where j.id = job_applications.job_id and j.status = 'open'));
create policy "applications status by poster" on public.job_applications for update
  using (exists (select 1 from public.jobs j join public.companies c on c.id = j.company_id
                 where j.id = job_applications.job_id and c.created_by = auth_uid()));
create policy "applications withdraw" on public.job_applications for delete
  using (user_id = auth_uid());

revoke update on public.job_applications from anon, authenticated;
grant update (status) on public.job_applications to authenticated;

-- Tutor profiles
create policy "tutors read" on public.tutor_profiles for select
  using (is_active or user_id = auth_uid());
create policy "tutors upsert self" on public.tutor_profiles for insert
  with check (user_id = auth_uid() and public.is_full_user());
create policy "tutors update self" on public.tutor_profiles for update
  using (user_id = auth_uid()) with check (user_id = auth_uid());

revoke insert, update on public.tutor_profiles from anon, authenticated;
grant insert (user_id, headline, about, hourly_rate, currency, mode, city, is_active)
  on public.tutor_profiles to authenticated;
grant update (headline, about, hourly_rate, currency, mode, city, is_active)
  on public.tutor_profiles to authenticated;

create policy "tutor subjects read" on public.tutor_subjects for select using (true);
create policy "tutor subjects own" on public.tutor_subjects for insert
  with check (tutor_id = auth_uid());
create policy "tutor subjects delete" on public.tutor_subjects for delete
  using (tutor_id = auth_uid());

create policy "availability read" on public.tutor_availability for select using (true);
create policy "availability own insert" on public.tutor_availability for insert
  with check (tutor_id = auth_uid());
create policy "availability own delete" on public.tutor_availability for delete
  using (tutor_id = auth_uid());

-- Bookings: both sides read; student requests; either side updates status
-- (client enforces sensible transitions; low-stakes data).
create policy "bookings read" on public.bookings for select
  using (student_id = auth_uid() or tutor_id = auth_uid());
create policy "bookings request" on public.bookings for insert
  with check (student_id = auth_uid() and public.is_full_user() and status = 'requested'
              and tutor_id <> auth_uid());
create policy "bookings update" on public.bookings for update
  using (student_id = auth_uid() or tutor_id = auth_uid());

revoke insert, update on public.bookings from anon, authenticated;
grant insert (tutor_id, student_id, subject_id, starts_at, duration_min, note)
  on public.bookings to authenticated;
grant update (status, meeting_url) on public.bookings to authenticated;

-- Reviews: only the student of a completed booking, once (PK = booking)
create policy "reviews read" on public.tutor_reviews for select using (true);
create policy "reviews insert" on public.tutor_reviews for insert
  with check (
    student_id = auth_uid()
    and exists (select 1 from public.bookings b
                where b.id = tutor_reviews.booking_id
                  and b.student_id = auth_uid()
                  and b.tutor_id = tutor_reviews.tutor_id
                  and b.status = 'completed')
  );

-- Events
create policy "events read" on public.events for select
  using (status in ('published','completed') or organizer_id = auth_uid());
create policy "events create" on public.events for insert
  with check (organizer_id = auth_uid() and public.is_full_user());
create policy "events update own" on public.events for update
  using (organizer_id = auth_uid()) with check (organizer_id = auth_uid());

revoke insert, update on public.events from anon, authenticated;
grant insert (organizer_id, university_id, type, title, description, cover_path,
              venue, map_url, starts_at, ends_at, capacity)
  on public.events to authenticated;
grant update (title, description, cover_path, venue, map_url, starts_at, ends_at,
              capacity, status)
  on public.events to authenticated;

-- Registrations: created ONLY by the event-tickets Edge Function (HMAC codes).
create policy "registrations read" on public.event_registrations for select
  using (user_id = auth_uid()
         or exists (select 1 from public.events e
                    where e.id = event_registrations.event_id and e.organizer_id = auth_uid()));
create policy "registrations cancel own" on public.event_registrations for delete
  using (user_id = auth_uid()
         and exists (select 1 from public.events e
                     where e.id = event_registrations.event_id and e.starts_at > now()));

-- ── Storage ──────────────────────────────────────────────────────────────────

-- Private resumes; a job poster may read files attached to applications
-- on their jobs (matched via the denormalized resume_path).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('resumes', 'resumes', false, 10485760, array[
  'application/pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
])
on conflict (id) do nothing;

create policy "resumes owner write"
  on storage.objects for insert
  with check (bucket_id = 'resumes' and (storage.foldername(name))[1] = auth.uid()::text);

create policy "resumes owner or poster read"
  on storage.objects for select
  using (bucket_id = 'resumes' and (
    (storage.foldername(name))[1] = auth.uid()::text
    or exists (select 1 from public.job_applications ja
               join public.jobs j on j.id = ja.job_id
               join public.companies c on c.id = j.company_id
               where ja.resume_path = storage.objects.name
                 and c.created_by = auth.uid())
  ));

create policy "resumes owner delete"
  on storage.objects for delete
  using (bucket_id = 'resumes' and (storage.foldername(name))[1] = auth.uid()::text);

-- Public event covers
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('event-covers', 'event-covers', true, 5242880, array['image/jpeg','image/png','image/webp'])
on conflict (id) do nothing;

create policy "event-covers public read"
  on storage.objects for select
  using (bucket_id = 'event-covers');

create policy "event-covers owner write"
  on storage.objects for insert
  with check (bucket_id = 'event-covers' and (storage.foldername(name))[1] = auth.uid()::text);

create policy "event-covers owner delete"
  on storage.objects for delete
  using (bucket_id = 'event-covers' and (storage.foldername(name))[1] = auth.uid()::text);

-- ===== seed/00_iraq_universities.sql =====
-- UniHub seed — Iraq & Kurdistan Region launch data
-- Run after migrations: psql -f supabase/seed/00_iraq_universities.sql

insert into public.countries (code, name) values
  ('IQ', '{"en":"Iraq","ckb":"عێراق","kmr":"Îraq","ar":"العراق"}')
on conflict (code) do nothing;

with iq as (select id from public.countries where code = 'IQ')
insert into public.universities (country_id, name, slug, city) values
  ((select id from iq), '{"en":"Salahaddin University-Erbil","ckb":"زانکۆی سەڵاحەدین-هەولێر","ar":"جامعة صلاح الدين-أربيل"}', 'salahaddin-university', 'Erbil'),
  ((select id from iq), '{"en":"University of Sulaimani","ckb":"زانکۆی سلێمانی","ar":"جامعة السليمانية"}', 'university-of-sulaimani', 'Sulaymaniyah'),
  ((select id from iq), '{"en":"University of Duhok","ckb":"زانکۆی دهۆک","ar":"جامعة دهوك"}', 'university-of-duhok', 'Duhok'),
  ((select id from iq), '{"en":"University of Kurdistan Hewlêr","ckb":"زانکۆی کوردستان هەولێر","ar":"جامعة كردستان أربيل"}', 'ukh', 'Erbil'),
  ((select id from iq), '{"en":"Erbil Polytechnic University","ckb":"زانکۆی پۆلیتەکنیکی هەولێر","ar":"جامعة أربيل التقنية"}', 'erbil-polytechnic', 'Erbil'),
  ((select id from iq), '{"en":"Sulaimani Polytechnic University","ckb":"زانکۆی پۆلیتەکنیکی سلێمانی","ar":"جامعة السليمانية التقنية"}', 'sulaimani-polytechnic', 'Sulaymaniyah'),
  ((select id from iq), '{"en":"Duhok Polytechnic University","ckb":"زانکۆی پۆلیتەکنیکی دهۆک","ar":"جامعة دهوك التقنية"}', 'duhok-polytechnic', 'Duhok'),
  ((select id from iq), '{"en":"Koya University","ckb":"زانکۆی کۆیە","ar":"جامعة كويه"}', 'koya-university', 'Koya'),
  ((select id from iq), '{"en":"Soran University","ckb":"زانکۆی سۆران","ar":"جامعة سوران"}', 'soran-university', 'Soran'),
  ((select id from iq), '{"en":"University of Zakho","ckb":"زانکۆی زاخۆ","ar":"جامعة زاخو"}', 'university-of-zakho', 'Zakho'),
  ((select id from iq), '{"en":"University of Baghdad","ckb":"زانکۆی بەغدا","ar":"جامعة بغداد"}', 'university-of-baghdad', 'Baghdad'),
  ((select id from iq), '{"en":"University of Mosul","ckb":"زانکۆی موسڵ","ar":"جامعة الموصل"}', 'university-of-mosul', 'Mosul'),
  ((select id from iq), '{"en":"University of Basrah","ckb":"زانکۆی بەسرە","ar":"جامعة البصرة"}', 'university-of-basrah', 'Basrah'),
  ((select id from iq), '{"en":"Al-Mustansiriya University","ckb":"زانکۆی موستەنسریە","ar":"الجامعة المستنصرية"}', 'mustansiriya', 'Baghdad'),
  ((select id from iq), '{"en":"University of Technology, Iraq","ckb":"زانکۆی تەکنەلۆژیا","ar":"الجامعة التكنولوجية"}', 'uot-iraq', 'Baghdad')
on conflict (slug) do nothing;

insert into public.interests (slug, name, icon) values
  ('programming', '{"en":"Programming","ckb":"پرۆگرامسازی","ar":"البرمجة"}', 'code'),
  ('engineering', '{"en":"Engineering","ckb":"ئەندازیاری","ar":"الهندسة"}', 'wrench'),
  ('medicine',    '{"en":"Medicine","ckb":"پزیشکی","ar":"الطب"}', 'stethoscope'),
  ('business',    '{"en":"Business","ckb":"بازرگانی","ar":"الأعمال"}', 'briefcase'),
  ('law',         '{"en":"Law","ckb":"یاسا","ar":"القانون"}', 'scale'),
  ('agriculture', '{"en":"Agriculture","ckb":"کشتوکاڵ","ar":"الزراعة"}', 'sprout'),
  ('languages',   '{"en":"Languages","ckb":"زمانەکان","ar":"اللغات"}', 'languages'),
  ('design',      '{"en":"Design","ckb":"دیزاین","ar":"التصميم"}', 'palette'),
  ('sports',      '{"en":"Sports","ckb":"وەرزش","ar":"الرياضة"}', 'dumbbell'),
  ('music',       '{"en":"Music","ckb":"مۆسیقا","ar":"الموسيقى"}', 'music'),
  ('gaming',      '{"en":"Gaming","ckb":"یاری","ar":"الألعاب"}', 'gamepad-2'),
  ('photography', '{"en":"Photography","ckb":"وێنەگرتن","ar":"التصوير"}', 'camera'),
  ('volunteering','{"en":"Volunteering","ckb":"خۆبەخشی","ar":"التطوع"}', 'heart-handshake'),
  ('research',    '{"en":"Research","ckb":"توێژینەوە","ar":"البحث العلمي"}', 'microscope'),
  ('ai',          '{"en":"AI & Data","ckb":"ژیریی دەستکرد","ar":"الذكاء الاصطناعي"}', 'bot')
on conflict (slug) do nothing;

-- ===== seed/01_colleges_departments.sql =====
-- UniHub seed — bootstrap college/department structure
-- Generic academic structure applied to every seeded university so onboarding
-- works day one. Real per-university curation replaces/extends this later
-- (admin tooling, Phase 2+). Idempotent: skips universities that already have colleges.

do $$
declare
  uni record;
  col_id uuid;
begin
  for uni in
    select u.id from public.universities u
    where not exists (select 1 from public.colleges c where c.university_id = u.id)
  loop
    -- Engineering
    insert into public.colleges (university_id, name)
    values (uni.id, '{"en":"College of Engineering","ckb":"کۆلێژی ئەندازیاری","ar":"كلية الهندسة"}')
    returning id into col_id;
    insert into public.departments (college_id, name, stages) values
      (col_id, '{"en":"Software Engineering","ckb":"ئەندازیاری سۆفتوێر","ar":"هندسة البرمجيات"}', 4),
      (col_id, '{"en":"Civil Engineering","ckb":"ئەندازیاری شارستانی","ar":"الهندسة المدنية"}', 4),
      (col_id, '{"en":"Electrical Engineering","ckb":"ئەندازیاری کارەبا","ar":"الهندسة الكهربائية"}', 4),
      (col_id, '{"en":"Architecture","ckb":"ئەندازیاری تەلارسازی","ar":"هندسة العمارة"}', 5);

    -- Science
    insert into public.colleges (university_id, name)
    values (uni.id, '{"en":"College of Science","ckb":"کۆلێژی زانست","ar":"كلية العلوم"}')
    returning id into col_id;
    insert into public.departments (college_id, name, stages) values
      (col_id, '{"en":"Computer Science","ckb":"زانستی کۆمپیوتەر","ar":"علوم الحاسوب"}', 4),
      (col_id, '{"en":"Mathematics","ckb":"ماتماتیک","ar":"الرياضيات"}', 4),
      (col_id, '{"en":"Physics","ckb":"فیزیا","ar":"الفيزياء"}', 4),
      (col_id, '{"en":"Chemistry","ckb":"کیمیا","ar":"الكيمياء"}', 4),
      (col_id, '{"en":"Biology","ckb":"بایۆلۆجی","ar":"علوم الحياة"}', 4);

    -- Medicine
    insert into public.colleges (university_id, name)
    values (uni.id, '{"en":"College of Medicine","ckb":"کۆلێژی پزیشکی","ar":"كلية الطب"}')
    returning id into col_id;
    insert into public.departments (college_id, name, stages) values
      (col_id, '{"en":"General Medicine","ckb":"پزیشکی گشتی","ar":"الطب العام"}', 6),
      (col_id, '{"en":"Dentistry","ckb":"پزیشکی ددان","ar":"طب الأسنان"}', 5),
      (col_id, '{"en":"Pharmacy","ckb":"دەرمانسازی","ar":"الصيدلة"}', 5),
      (col_id, '{"en":"Nursing","ckb":"پەرستاری","ar":"التمريض"}', 4);

    -- Administration & Economics
    insert into public.colleges (university_id, name)
    values (uni.id, '{"en":"College of Administration & Economics","ckb":"کۆلێژی کارگێڕی و ئابووری","ar":"كلية الإدارة والاقتصاد"}')
    returning id into col_id;
    insert into public.departments (college_id, name, stages) values
      (col_id, '{"en":"Business Administration","ckb":"کارگێڕی کار","ar":"إدارة الأعمال"}', 4),
      (col_id, '{"en":"Accounting","ckb":"ژمێریاری","ar":"المحاسبة"}', 4),
      (col_id, '{"en":"Economics","ckb":"ئابووری","ar":"الاقتصاد"}', 4);

    -- Law & Politics
    insert into public.colleges (university_id, name)
    values (uni.id, '{"en":"College of Law & Politics","ckb":"کۆلێژی یاسا و ڕامیاری","ar":"كلية القانون والسياسة"}')
    returning id into col_id;
    insert into public.departments (college_id, name, stages) values
      (col_id, '{"en":"Law","ckb":"یاسا","ar":"القانون"}', 4),
      (col_id, '{"en":"Political Science","ckb":"زانستی ڕامیاری","ar":"العلوم السياسية"}', 4);

    -- Languages
    insert into public.colleges (university_id, name)
    values (uni.id, '{"en":"College of Languages","ckb":"کۆلێژی زمان","ar":"كلية اللغات"}')
    returning id into col_id;
    insert into public.departments (college_id, name, stages) values
      (col_id, '{"en":"English","ckb":"ئینگلیزی","ar":"اللغة الإنجليزية"}', 4),
      (col_id, '{"en":"Kurdish","ckb":"کوردی","ar":"اللغة الكردية"}', 4),
      (col_id, '{"en":"Arabic","ckb":"عەرەبی","ar":"اللغة العربية"}', 4);

    -- Education
    insert into public.colleges (university_id, name)
    values (uni.id, '{"en":"College of Education","ckb":"کۆلێژی پەروەردە","ar":"كلية التربية"}')
    returning id into col_id;
    insert into public.departments (college_id, name, stages) values
      (col_id, '{"en":"General Education","ckb":"پەروەردەی گشتی","ar":"التربية العامة"}', 4),
      (col_id, '{"en":"Psychology","ckb":"دەروونناسی","ar":"علم النفس"}', 4);

    -- Agriculture
    insert into public.colleges (university_id, name)
    values (uni.id, '{"en":"College of Agriculture","ckb":"کۆلێژی کشتوکاڵ","ar":"كلية الزراعة"}')
    returning id into col_id;
    insert into public.departments (college_id, name, stages) values
      (col_id, '{"en":"Plant Production","ckb":"بەرهەمهێنانی ڕووەک","ar":"الإنتاج النباتي"}', 4),
      (col_id, '{"en":"Animal Production","ckb":"بەرهەمهێنانی ئاژەڵ","ar":"الإنتاج الحيواني"}', 4);
  end loop;
end $$;

-- ===== seed/02_communities.sql =====
-- UniHub seed 02 — starter global communities (university_id null = global).
-- Names/descriptions are jsonb i18n maps like the academic seed.

insert into public.communities (slug, name, description, icon) values
  ('general',
   '{"en":"General","ckb":"گشتی","kmr":"Giştî","ar":"عام"}',
   '{"en":"Anything student life — questions, tips, chat","ckb":"هەر شتێکی ژیانی خوێندکاری — پرسیار، ئامۆژگاری، گفتوگۆ","kmr":"Her tiştê jiyana xwendekaran — pirs, şîret, sohbet","ar":"كل ما يخص حياة الطلاب — أسئلة ونصائح ونقاش"}',
   '💬'),
  ('study-help',
   '{"en":"Study Help","ckb":"یارمەتی خوێندن","kmr":"Alîkariya Xwendinê","ar":"مساعدة دراسية"}',
   '{"en":"Ask questions, get answers from other students","ckb":"پرسیار بکە و وەڵام لە خوێندکارانی دیکە وەربگرە","kmr":"Pirsan bipirse, bersivan ji xwendekarên din bigire","ar":"اطرح أسئلتك واحصل على إجابات من طلاب آخرين"}',
   '📚'),
  ('programming',
   '{"en":"Programming","ckb":"پرۆگرامسازی","kmr":"Bernamesazî","ar":"البرمجة"}',
   '{"en":"Code, projects, debugging, careers in tech","ckb":"کۆد، پرۆژە، هەڵەدۆزینەوە، کاری تەکنەلۆژیا","kmr":"Kod, proje, debug, karên teknolojiyê","ar":"الأكواد والمشاريع وتصحيح الأخطاء ومهن التقنية"}',
   '💻'),
  ('medical',
   '{"en":"Medical","ckb":"پزیشکی","kmr":"Bijîşkî","ar":"الطب"}',
   '{"en":"Med, dentistry, pharmacy and nursing students","ckb":"خوێندکارانی پزیشکی، ددان، دەرمانسازی و پەرستاری","kmr":"Xwendekarên bijîşkî, diranan, dermansazî û nexweşvaniyê","ar":"طلاب الطب وطب الأسنان والصيدلة والتمريض"}',
   '🩺'),
  ('engineering',
   '{"en":"Engineering","ckb":"ئەندازیاری","kmr":"Endezyarî","ar":"الهندسة"}',
   '{"en":"All engineering branches — projects and coursework","ckb":"هەموو لقەکانی ئەندازیاری — پرۆژە و وانەکان","kmr":"Hemû şaxên endezyariyê — proje û dersan","ar":"جميع فروع الهندسة — مشاريع ومقررات"}',
   '⚙️'),
  ('campus-life',
   '{"en":"Campus Life","ckb":"ژیانی زانکۆ","kmr":"Jiyana Kampusê","ar":"حياة الجامعة"}',
   '{"en":"Events, clubs, housing, food and everything around campus","ckb":"چالاکی، یانە، نیشتەجێبوون، خواردن و هەموو شتێکی دەوروبەری زانکۆ","kmr":"Çalakî, klub, mal, xwarin û her tiştê derdora kampusê","ar":"فعاليات ونوادٍ وسكن وطعام وكل ما حول الحرم الجامعي"}',
   '🎉')
on conflict (slug) do nothing;

