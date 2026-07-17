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
