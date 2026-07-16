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
