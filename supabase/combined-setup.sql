-- UniHub — combined schema + seed (migrations 00001-00007 + seeds)
-- FRESH projects only: paste into Supabase SQL Editor and Run.
-- Existing projects: paste only the migration files you haven't run yet.

-- ===== supabase\migrations\00001_extensions_and_helpers.sql =====
-- UniHub 00001 â€” extensions & shared helpers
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

-- ===== supabase\migrations\00002_academic_structure.sql =====
-- UniHub 00002 â€” geography & academic structure
-- countries â†’ universities â†’ colleges â†’ departments â†’ subjects, plus interests.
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

-- Reference data: world-readable, admin-written (service role only â€” no write policies).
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

-- ===== supabase\migrations\00003_profiles.sql =====
-- UniHub 00003 â€” profiles, settings, interests, follows, blocks, devices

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
-- part; collisions get a random suffix. Anonymous (guest) users get no profile â€”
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

-- â”€â”€ RLS â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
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

-- ===== supabase\migrations\00004_storage_avatars.sql =====
-- UniHub 00004 â€” avatar storage bucket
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

-- ===== supabase\migrations\00005_resources.sql =====
-- UniHub 00005 â€” resources (library + notes), social layer, storage
-- docs/03-database-schema.md Â§2.3. Phase 2 note: status defaults to 'published'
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

-- Polymorphic bookmarks â€” resources now; posts/listings/jobs/events reuse it later.
create table public.bookmarks (
  user_id     uuid references public.profiles(id) on delete cascade,
  entity_type text not null check (entity_type in ('resource','post','listing','job','event','tutor')),
  entity_id   uuid not null,
  created_at  timestamptz not null default now(),
  primary key (user_id, entity_type, entity_id)
);

-- Polymorphic comments â€” resources now; posts/events reuse it later.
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

-- â”€â”€ Indexes (hot paths from docs/03 Â§3) â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
create index on public.resources (department_id, type, status, created_at desc);
create index on public.resources (uploader_id, created_at desc);
create index on public.resources (status, trending_score desc);
create index on public.resources (status, downloads_count desc);
create index resources_search on public.resources using gin (search_tsv);
create index on public.comments (entity_type, entity_id, created_at);
create index on public.comments (parent_id);
create index on public.bookmarks (user_id, entity_type, created_at desc);
create index on public.downloads (user_id, created_at desc);

-- â”€â”€ Counter triggers â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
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

-- â”€â”€ RLS â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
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

-- â”€â”€ Storage: private resources bucket â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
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

-- ===== supabase\migrations\00006_fix_profiles_rls_recursion.sql =====
-- UniHub 00006 â€” fix "infinite recursion detected in policy" on profiles
--
-- 00003's profiles policies contained subqueries on profiles itself (and on
-- RLS-filtered user_settings), which makes Postgres reject EVERY select/update
-- of profiles. Fix:
--   1. security-definer helpers (owned by postgres â†’ bypass RLS â†’ no recursion,
--      and they read user_settings correctly instead of through the caller's RLS)
--   2. simple update policy; server-authoritative columns are now protected by
--      a BEFORE UPDATE trigger instead of policy column comparisons
--   3. counter trigger functions set a transaction-local bypass flag so they
--      can keep maintaining the protected counter columns

-- â”€â”€ 1. Helpers â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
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

-- â”€â”€ 2. Recreate policies without self-references â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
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

-- â”€â”€ 3. Guard trigger for server-authoritative columns â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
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

-- â”€â”€ 4. Counter functions opt in to the bypass flag â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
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

-- ===== supabase\migrations\00007_ai_chat.sql =====
-- UniHub 00007 â€” AI assistant: conversations, messages, usage metering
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

-- ===== supabase\seed\00_iraq_universities.sql =====
-- UniHub seed â€” Iraq & Kurdistan Region launch data
-- Run after migrations: psql -f supabase/seed/00_iraq_universities.sql

insert into public.countries (code, name) values
  ('IQ', '{"en":"Iraq","ckb":"Ø¹ÛŽØ±Ø§Ù‚","kmr":"ÃŽraq","ar":"Ø§Ù„Ø¹Ø±Ø§Ù‚"}')
on conflict (code) do nothing;

with iq as (select id from public.countries where code = 'IQ')
insert into public.universities (country_id, name, slug, city) values
  ((select id from iq), '{"en":"Salahaddin University-Erbil","ckb":"Ø²Ø§Ù†Ú©Û†ÛŒ Ø³Û•ÚµØ§Ø­Û•Ø¯ÛŒÙ†-Ù‡Û•ÙˆÙ„ÛŽØ±","ar":"Ø¬Ø§Ù…Ø¹Ø© ØµÙ„Ø§Ø­ Ø§Ù„Ø¯ÙŠÙ†-Ø£Ø±Ø¨ÙŠÙ„"}', 'salahaddin-university', 'Erbil'),
  ((select id from iq), '{"en":"University of Sulaimani","ckb":"Ø²Ø§Ù†Ú©Û†ÛŒ Ø³Ù„ÛŽÙ…Ø§Ù†ÛŒ","ar":"Ø¬Ø§Ù…Ø¹Ø© Ø§Ù„Ø³Ù„ÙŠÙ…Ø§Ù†ÙŠØ©"}', 'university-of-sulaimani', 'Sulaymaniyah'),
  ((select id from iq), '{"en":"University of Duhok","ckb":"Ø²Ø§Ù†Ú©Û†ÛŒ Ø¯Ù‡Û†Ú©","ar":"Ø¬Ø§Ù…Ø¹Ø© Ø¯Ù‡ÙˆÙƒ"}', 'university-of-duhok', 'Duhok'),
  ((select id from iq), '{"en":"University of Kurdistan HewlÃªr","ckb":"Ø²Ø§Ù†Ú©Û†ÛŒ Ú©ÙˆØ±Ø¯Ø³ØªØ§Ù† Ù‡Û•ÙˆÙ„ÛŽØ±","ar":"Ø¬Ø§Ù…Ø¹Ø© ÙƒØ±Ø¯Ø³ØªØ§Ù† Ø£Ø±Ø¨ÙŠÙ„"}', 'ukh', 'Erbil'),
  ((select id from iq), '{"en":"Erbil Polytechnic University","ckb":"Ø²Ø§Ù†Ú©Û†ÛŒ Ù¾Û†Ù„ÛŒØªÛ•Ú©Ù†ÛŒÚ©ÛŒ Ù‡Û•ÙˆÙ„ÛŽØ±","ar":"Ø¬Ø§Ù…Ø¹Ø© Ø£Ø±Ø¨ÙŠÙ„ Ø§Ù„ØªÙ‚Ù†ÙŠØ©"}', 'erbil-polytechnic', 'Erbil'),
  ((select id from iq), '{"en":"Sulaimani Polytechnic University","ckb":"Ø²Ø§Ù†Ú©Û†ÛŒ Ù¾Û†Ù„ÛŒØªÛ•Ú©Ù†ÛŒÚ©ÛŒ Ø³Ù„ÛŽÙ…Ø§Ù†ÛŒ","ar":"Ø¬Ø§Ù…Ø¹Ø© Ø§Ù„Ø³Ù„ÙŠÙ…Ø§Ù†ÙŠØ© Ø§Ù„ØªÙ‚Ù†ÙŠØ©"}', 'sulaimani-polytechnic', 'Sulaymaniyah'),
  ((select id from iq), '{"en":"Duhok Polytechnic University","ckb":"Ø²Ø§Ù†Ú©Û†ÛŒ Ù¾Û†Ù„ÛŒØªÛ•Ú©Ù†ÛŒÚ©ÛŒ Ø¯Ù‡Û†Ú©","ar":"Ø¬Ø§Ù…Ø¹Ø© Ø¯Ù‡ÙˆÙƒ Ø§Ù„ØªÙ‚Ù†ÙŠØ©"}', 'duhok-polytechnic', 'Duhok'),
  ((select id from iq), '{"en":"Koya University","ckb":"Ø²Ø§Ù†Ú©Û†ÛŒ Ú©Û†ÛŒÛ•","ar":"Ø¬Ø§Ù…Ø¹Ø© ÙƒÙˆÙŠÙ‡"}', 'koya-university', 'Koya'),
  ((select id from iq), '{"en":"Soran University","ckb":"Ø²Ø§Ù†Ú©Û†ÛŒ Ø³Û†Ø±Ø§Ù†","ar":"Ø¬Ø§Ù…Ø¹Ø© Ø³ÙˆØ±Ø§Ù†"}', 'soran-university', 'Soran'),
  ((select id from iq), '{"en":"University of Zakho","ckb":"Ø²Ø§Ù†Ú©Û†ÛŒ Ø²Ø§Ø®Û†","ar":"Ø¬Ø§Ù…Ø¹Ø© Ø²Ø§Ø®Ùˆ"}', 'university-of-zakho', 'Zakho'),
  ((select id from iq), '{"en":"University of Baghdad","ckb":"Ø²Ø§Ù†Ú©Û†ÛŒ Ø¨Û•ØºØ¯Ø§","ar":"Ø¬Ø§Ù…Ø¹Ø© Ø¨ØºØ¯Ø§Ø¯"}', 'university-of-baghdad', 'Baghdad'),
  ((select id from iq), '{"en":"University of Mosul","ckb":"Ø²Ø§Ù†Ú©Û†ÛŒ Ù…ÙˆØ³Úµ","ar":"Ø¬Ø§Ù…Ø¹Ø© Ø§Ù„Ù…ÙˆØµÙ„"}', 'university-of-mosul', 'Mosul'),
  ((select id from iq), '{"en":"University of Basrah","ckb":"Ø²Ø§Ù†Ú©Û†ÛŒ Ø¨Û•Ø³Ø±Û•","ar":"Ø¬Ø§Ù…Ø¹Ø© Ø§Ù„Ø¨ØµØ±Ø©"}', 'university-of-basrah', 'Basrah'),
  ((select id from iq), '{"en":"Al-Mustansiriya University","ckb":"Ø²Ø§Ù†Ú©Û†ÛŒ Ù…ÙˆØ³ØªÛ•Ù†Ø³Ø±ÛŒÛ•","ar":"Ø§Ù„Ø¬Ø§Ù…Ø¹Ø© Ø§Ù„Ù…Ø³ØªÙ†ØµØ±ÙŠØ©"}', 'mustansiriya', 'Baghdad'),
  ((select id from iq), '{"en":"University of Technology, Iraq","ckb":"Ø²Ø§Ù†Ú©Û†ÛŒ ØªÛ•Ú©Ù†Û•Ù„Û†Ú˜ÛŒØ§","ar":"Ø§Ù„Ø¬Ø§Ù…Ø¹Ø© Ø§Ù„ØªÙƒÙ†ÙˆÙ„ÙˆØ¬ÙŠØ©"}', 'uot-iraq', 'Baghdad')
on conflict (slug) do nothing;

insert into public.interests (slug, name, icon) values
  ('programming', '{"en":"Programming","ckb":"Ù¾Ø±Û†Ú¯Ø±Ø§Ù…Ø³Ø§Ø²ÛŒ","ar":"Ø§Ù„Ø¨Ø±Ù…Ø¬Ø©"}', 'code'),
  ('engineering', '{"en":"Engineering","ckb":"Ø¦Û•Ù†Ø¯Ø§Ø²ÛŒØ§Ø±ÛŒ","ar":"Ø§Ù„Ù‡Ù†Ø¯Ø³Ø©"}', 'wrench'),
  ('medicine',    '{"en":"Medicine","ckb":"Ù¾Ø²ÛŒØ´Ú©ÛŒ","ar":"Ø§Ù„Ø·Ø¨"}', 'stethoscope'),
  ('business',    '{"en":"Business","ckb":"Ø¨Ø§Ø²Ø±Ú¯Ø§Ù†ÛŒ","ar":"Ø§Ù„Ø£Ø¹Ù…Ø§Ù„"}', 'briefcase'),
  ('law',         '{"en":"Law","ckb":"ÛŒØ§Ø³Ø§","ar":"Ø§Ù„Ù‚Ø§Ù†ÙˆÙ†"}', 'scale'),
  ('agriculture', '{"en":"Agriculture","ckb":"Ú©Ø´ØªÙˆÚ©Ø§Úµ","ar":"Ø§Ù„Ø²Ø±Ø§Ø¹Ø©"}', 'sprout'),
  ('languages',   '{"en":"Languages","ckb":"Ø²Ù…Ø§Ù†Û•Ú©Ø§Ù†","ar":"Ø§Ù„Ù„ØºØ§Øª"}', 'languages'),
  ('design',      '{"en":"Design","ckb":"Ø¯ÛŒØ²Ø§ÛŒÙ†","ar":"Ø§Ù„ØªØµÙ…ÙŠÙ…"}', 'palette'),
  ('sports',      '{"en":"Sports","ckb":"ÙˆÛ•Ø±Ø²Ø´","ar":"Ø§Ù„Ø±ÙŠØ§Ø¶Ø©"}', 'dumbbell'),
  ('music',       '{"en":"Music","ckb":"Ù…Û†Ø³ÛŒÙ‚Ø§","ar":"Ø§Ù„Ù…ÙˆØ³ÙŠÙ‚Ù‰"}', 'music'),
  ('gaming',      '{"en":"Gaming","ckb":"ÛŒØ§Ø±ÛŒ","ar":"Ø§Ù„Ø£Ù„Ø¹Ø§Ø¨"}', 'gamepad-2'),
  ('photography', '{"en":"Photography","ckb":"ÙˆÛŽÙ†Û•Ú¯Ø±ØªÙ†","ar":"Ø§Ù„ØªØµÙˆÙŠØ±"}', 'camera'),
  ('volunteering','{"en":"Volunteering","ckb":"Ø®Û†Ø¨Û•Ø®Ø´ÛŒ","ar":"Ø§Ù„ØªØ·ÙˆØ¹"}', 'heart-handshake'),
  ('research',    '{"en":"Research","ckb":"ØªÙˆÛŽÚ˜ÛŒÙ†Û•ÙˆÛ•","ar":"Ø§Ù„Ø¨Ø­Ø« Ø§Ù„Ø¹Ù„Ù…ÙŠ"}', 'microscope'),
  ('ai',          '{"en":"AI & Data","ckb":"Ú˜ÛŒØ±ÛŒÛŒ Ø¯Û•Ø³ØªÚ©Ø±Ø¯","ar":"Ø§Ù„Ø°ÙƒØ§Ø¡ Ø§Ù„Ø§ØµØ·Ù†Ø§Ø¹ÙŠ"}', 'bot')
on conflict (slug) do nothing;

-- ===== supabase\seed\01_colleges_departments.sql =====
-- UniHub seed â€” bootstrap college/department structure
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
    values (uni.id, '{"en":"College of Engineering","ckb":"Ú©Û†Ù„ÛŽÚ˜ÛŒ Ø¦Û•Ù†Ø¯Ø§Ø²ÛŒØ§Ø±ÛŒ","ar":"ÙƒÙ„ÙŠØ© Ø§Ù„Ù‡Ù†Ø¯Ø³Ø©"}')
    returning id into col_id;
    insert into public.departments (college_id, name, stages) values
      (col_id, '{"en":"Software Engineering","ckb":"Ø¦Û•Ù†Ø¯Ø§Ø²ÛŒØ§Ø±ÛŒ Ø³Û†ÙØªÙˆÛŽØ±","ar":"Ù‡Ù†Ø¯Ø³Ø© Ø§Ù„Ø¨Ø±Ù…Ø¬ÙŠØ§Øª"}', 4),
      (col_id, '{"en":"Civil Engineering","ckb":"Ø¦Û•Ù†Ø¯Ø§Ø²ÛŒØ§Ø±ÛŒ Ø´Ø§Ø±Ø³ØªØ§Ù†ÛŒ","ar":"Ø§Ù„Ù‡Ù†Ø¯Ø³Ø© Ø§Ù„Ù…Ø¯Ù†ÙŠØ©"}', 4),
      (col_id, '{"en":"Electrical Engineering","ckb":"Ø¦Û•Ù†Ø¯Ø§Ø²ÛŒØ§Ø±ÛŒ Ú©Ø§Ø±Û•Ø¨Ø§","ar":"Ø§Ù„Ù‡Ù†Ø¯Ø³Ø© Ø§Ù„ÙƒÙ‡Ø±Ø¨Ø§Ø¦ÙŠØ©"}', 4),
      (col_id, '{"en":"Architecture","ckb":"Ø¦Û•Ù†Ø¯Ø§Ø²ÛŒØ§Ø±ÛŒ ØªÛ•Ù„Ø§Ø±Ø³Ø§Ø²ÛŒ","ar":"Ù‡Ù†Ø¯Ø³Ø© Ø§Ù„Ø¹Ù…Ø§Ø±Ø©"}', 5);

    -- Science
    insert into public.colleges (university_id, name)
    values (uni.id, '{"en":"College of Science","ckb":"Ú©Û†Ù„ÛŽÚ˜ÛŒ Ø²Ø§Ù†Ø³Øª","ar":"ÙƒÙ„ÙŠØ© Ø§Ù„Ø¹Ù„ÙˆÙ…"}')
    returning id into col_id;
    insert into public.departments (college_id, name, stages) values
      (col_id, '{"en":"Computer Science","ckb":"Ø²Ø§Ù†Ø³ØªÛŒ Ú©Û†Ù…Ù¾ÛŒÙˆØªÛ•Ø±","ar":"Ø¹Ù„ÙˆÙ… Ø§Ù„Ø­Ø§Ø³ÙˆØ¨"}', 4),
      (col_id, '{"en":"Mathematics","ckb":"Ù…Ø§ØªÙ…Ø§ØªÛŒÚ©","ar":"Ø§Ù„Ø±ÙŠØ§Ø¶ÙŠØ§Øª"}', 4),
      (col_id, '{"en":"Physics","ckb":"ÙÛŒØ²ÛŒØ§","ar":"Ø§Ù„ÙÙŠØ²ÙŠØ§Ø¡"}', 4),
      (col_id, '{"en":"Chemistry","ckb":"Ú©ÛŒÙ…ÛŒØ§","ar":"Ø§Ù„ÙƒÙŠÙ…ÙŠØ§Ø¡"}', 4),
      (col_id, '{"en":"Biology","ckb":"Ø¨Ø§ÛŒÛ†Ù„Û†Ø¬ÛŒ","ar":"Ø¹Ù„ÙˆÙ… Ø§Ù„Ø­ÙŠØ§Ø©"}', 4);

    -- Medicine
    insert into public.colleges (university_id, name)
    values (uni.id, '{"en":"College of Medicine","ckb":"Ú©Û†Ù„ÛŽÚ˜ÛŒ Ù¾Ø²ÛŒØ´Ú©ÛŒ","ar":"ÙƒÙ„ÙŠØ© Ø§Ù„Ø·Ø¨"}')
    returning id into col_id;
    insert into public.departments (college_id, name, stages) values
      (col_id, '{"en":"General Medicine","ckb":"Ù¾Ø²ÛŒØ´Ú©ÛŒ Ú¯Ø´ØªÛŒ","ar":"Ø§Ù„Ø·Ø¨ Ø§Ù„Ø¹Ø§Ù…"}', 6),
      (col_id, '{"en":"Dentistry","ckb":"Ù¾Ø²ÛŒØ´Ú©ÛŒ Ø¯Ø¯Ø§Ù†","ar":"Ø·Ø¨ Ø§Ù„Ø£Ø³Ù†Ø§Ù†"}', 5),
      (col_id, '{"en":"Pharmacy","ckb":"Ø¯Û•Ø±Ù…Ø§Ù†Ø³Ø§Ø²ÛŒ","ar":"Ø§Ù„ØµÙŠØ¯Ù„Ø©"}', 5),
      (col_id, '{"en":"Nursing","ckb":"Ù¾Û•Ø±Ø³ØªØ§Ø±ÛŒ","ar":"Ø§Ù„ØªÙ…Ø±ÙŠØ¶"}', 4);

    -- Administration & Economics
    insert into public.colleges (university_id, name)
    values (uni.id, '{"en":"College of Administration & Economics","ckb":"Ú©Û†Ù„ÛŽÚ˜ÛŒ Ú©Ø§Ø±Ú¯ÛŽÚ•ÛŒ Ùˆ Ø¦Ø§Ø¨ÙˆÙˆØ±ÛŒ","ar":"ÙƒÙ„ÙŠØ© Ø§Ù„Ø¥Ø¯Ø§Ø±Ø© ÙˆØ§Ù„Ø§Ù‚ØªØµØ§Ø¯"}')
    returning id into col_id;
    insert into public.departments (college_id, name, stages) values
      (col_id, '{"en":"Business Administration","ckb":"Ú©Ø§Ø±Ú¯ÛŽÚ•ÛŒ Ú©Ø§Ø±","ar":"Ø¥Ø¯Ø§Ø±Ø© Ø§Ù„Ø£Ø¹Ù…Ø§Ù„"}', 4),
      (col_id, '{"en":"Accounting","ckb":"Ú˜Ù…ÛŽØ±ÛŒØ§Ø±ÛŒ","ar":"Ø§Ù„Ù…Ø­Ø§Ø³Ø¨Ø©"}', 4),
      (col_id, '{"en":"Economics","ckb":"Ø¦Ø§Ø¨ÙˆÙˆØ±ÛŒ","ar":"Ø§Ù„Ø§Ù‚ØªØµØ§Ø¯"}', 4);

    -- Law & Politics
    insert into public.colleges (university_id, name)
    values (uni.id, '{"en":"College of Law & Politics","ckb":"Ú©Û†Ù„ÛŽÚ˜ÛŒ ÛŒØ§Ø³Ø§ Ùˆ Ú•Ø§Ù…ÛŒØ§Ø±ÛŒ","ar":"ÙƒÙ„ÙŠØ© Ø§Ù„Ù‚Ø§Ù†ÙˆÙ† ÙˆØ§Ù„Ø³ÙŠØ§Ø³Ø©"}')
    returning id into col_id;
    insert into public.departments (college_id, name, stages) values
      (col_id, '{"en":"Law","ckb":"ÛŒØ§Ø³Ø§","ar":"Ø§Ù„Ù‚Ø§Ù†ÙˆÙ†"}', 4),
      (col_id, '{"en":"Political Science","ckb":"Ø²Ø§Ù†Ø³ØªÛŒ Ú•Ø§Ù…ÛŒØ§Ø±ÛŒ","ar":"Ø§Ù„Ø¹Ù„ÙˆÙ… Ø§Ù„Ø³ÙŠØ§Ø³ÙŠØ©"}', 4);

    -- Languages
    insert into public.colleges (university_id, name)
    values (uni.id, '{"en":"College of Languages","ckb":"Ú©Û†Ù„ÛŽÚ˜ÛŒ Ø²Ù…Ø§Ù†","ar":"ÙƒÙ„ÙŠØ© Ø§Ù„Ù„ØºØ§Øª"}')
    returning id into col_id;
    insert into public.departments (college_id, name, stages) values
      (col_id, '{"en":"English","ckb":"Ø¦ÛŒÙ†Ú¯Ù„ÛŒØ²ÛŒ","ar":"Ø§Ù„Ù„ØºØ© Ø§Ù„Ø¥Ù†Ø¬Ù„ÙŠØ²ÙŠØ©"}', 4),
      (col_id, '{"en":"Kurdish","ckb":"Ú©ÙˆØ±Ø¯ÛŒ","ar":"Ø§Ù„Ù„ØºØ© Ø§Ù„ÙƒØ±Ø¯ÙŠØ©"}', 4),
      (col_id, '{"en":"Arabic","ckb":"Ø¹Û•Ø±Û•Ø¨ÛŒ","ar":"Ø§Ù„Ù„ØºØ© Ø§Ù„Ø¹Ø±Ø¨ÙŠØ©"}', 4);

    -- Education
    insert into public.colleges (university_id, name)
    values (uni.id, '{"en":"College of Education","ckb":"Ú©Û†Ù„ÛŽÚ˜ÛŒ Ù¾Û•Ø±ÙˆÛ•Ø±Ø¯Û•","ar":"ÙƒÙ„ÙŠØ© Ø§Ù„ØªØ±Ø¨ÙŠØ©"}')
    returning id into col_id;
    insert into public.departments (college_id, name, stages) values
      (col_id, '{"en":"General Education","ckb":"Ù¾Û•Ø±ÙˆÛ•Ø±Ø¯Û•ÛŒ Ú¯Ø´ØªÛŒ","ar":"Ø§Ù„ØªØ±Ø¨ÙŠØ© Ø§Ù„Ø¹Ø§Ù…Ø©"}', 4),
      (col_id, '{"en":"Psychology","ckb":"Ø¯Û•Ø±ÙˆÙˆÙ†Ù†Ø§Ø³ÛŒ","ar":"Ø¹Ù„Ù… Ø§Ù„Ù†ÙØ³"}', 4);

    -- Agriculture
    insert into public.colleges (university_id, name)
    values (uni.id, '{"en":"College of Agriculture","ckb":"Ú©Û†Ù„ÛŽÚ˜ÛŒ Ú©Ø´ØªÙˆÚ©Ø§Úµ","ar":"ÙƒÙ„ÙŠØ© Ø§Ù„Ø²Ø±Ø§Ø¹Ø©"}')
    returning id into col_id;
    insert into public.departments (college_id, name, stages) values
      (col_id, '{"en":"Plant Production","ckb":"Ø¨Û•Ø±Ù‡Û•Ù…Ù‡ÛŽÙ†Ø§Ù†ÛŒ Ú•ÙˆÙˆÛ•Ú©","ar":"Ø§Ù„Ø¥Ù†ØªØ§Ø¬ Ø§Ù„Ù†Ø¨Ø§ØªÙŠ"}', 4),
      (col_id, '{"en":"Animal Production","ckb":"Ø¨Û•Ø±Ù‡Û•Ù…Ù‡ÛŽÙ†Ø§Ù†ÛŒ Ø¦Ø§Ú˜Û•Úµ","ar":"Ø§Ù„Ø¥Ù†ØªØ§Ø¬ Ø§Ù„Ø­ÙŠÙˆØ§Ù†ÙŠ"}', 4);
  end loop;
end $$;

