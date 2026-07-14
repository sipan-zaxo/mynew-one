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
