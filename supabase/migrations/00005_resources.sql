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
