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
