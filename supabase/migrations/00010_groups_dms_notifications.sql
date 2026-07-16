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
