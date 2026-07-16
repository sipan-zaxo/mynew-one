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
