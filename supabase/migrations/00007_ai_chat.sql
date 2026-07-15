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
