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
