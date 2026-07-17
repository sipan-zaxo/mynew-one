-- UniHub 00012 — Jobs, Tutoring, Events (docs/03 §2.8-2.10)
-- Counters are trigger-maintained + column-grant locked (00009 pattern).
-- Event tickets are issued/verified ONLY by the event-tickets Edge Function
-- (HMAC-signed codes) — client inserts into event_registrations are blocked.

-- ── Jobs ─────────────────────────────────────────────────────────────────────

create table public.companies (
  id          uuid primary key default gen_random_uuid(),
  name        text not null check (char_length(name) between 2 and 120),
  slug        text not null unique,
  logo_url    text,
  about       text check (char_length(about) <= 2000),
  website     text,
  city        text,
  is_verified boolean not null default false,
  created_by  uuid references public.profiles(id),
  created_at  timestamptz not null default now()
);

create table public.jobs (
  id                 uuid primary key default gen_random_uuid(),
  company_id         uuid not null references public.companies(id) on delete cascade,
  title              text not null check (char_length(title) between 3 and 150),
  description        text not null check (char_length(description) between 10 and 10000),
  type               text not null check (type in ('full_time','part_time','internship','remote','freelance')),
  city               text,
  salary_min         numeric,
  salary_max         numeric,
  salary_currency    text default 'IQD' check (salary_currency in ('IQD','USD')),
  department_ids     uuid[] not null default '{}',
  apply_url          text,
  status             text not null default 'open' check (status in ('open','closed','draft')),
  applications_count integer not null default 0,
  expires_at         timestamptz,
  search_tsv         tsvector generated always as
                     (to_tsvector('simple', title || ' ' || description)) stored,
  created_at         timestamptz not null default now()
);

create table public.resumes (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references public.profiles(id) on delete cascade,
  file_path  text not null,
  file_name  text not null,
  is_default boolean not null default false,
  created_at timestamptz not null default now()
);

-- resume_path is denormalized so the job poster's storage-read policy can
-- match the object path without joining through resumes at read time.
create table public.job_applications (
  id          uuid primary key default gen_random_uuid(),
  job_id      uuid not null references public.jobs(id) on delete cascade,
  user_id     uuid not null references public.profiles(id) on delete cascade,
  resume_id   uuid references public.resumes(id) on delete set null,
  resume_path text,
  cover_note  text check (char_length(cover_note) <= 2000),
  status      text not null default 'applied'
              check (status in ('applied','viewed','shortlisted','rejected','hired')),
  created_at  timestamptz not null default now(),
  unique (job_id, user_id)
);

-- ── Tutoring ─────────────────────────────────────────────────────────────────

create table public.tutor_profiles (
  user_id        uuid primary key references public.profiles(id) on delete cascade,
  headline       text not null check (char_length(headline) between 3 and 120),
  about          text check (char_length(about) <= 2000),
  hourly_rate    numeric(12,0) not null check (hourly_rate >= 0),
  currency       text not null default 'IQD' check (currency in ('IQD','USD')),
  mode           text not null default 'both' check (mode in ('online','in_person','both')),
  city           text,
  avg_rating     numeric(2,1) not null default 0,
  reviews_count  integer not null default 0,
  sessions_count integer not null default 0,
  is_active      boolean not null default true,
  created_at     timestamptz not null default now()
);

create table public.tutor_subjects (
  tutor_id   uuid references public.tutor_profiles(user_id) on delete cascade,
  subject_id uuid references public.subjects(id) on delete cascade,
  primary key (tutor_id, subject_id)
);

create table public.tutor_availability (
  id        uuid primary key default gen_random_uuid(),
  tutor_id  uuid not null references public.tutor_profiles(user_id) on delete cascade,
  weekday   smallint not null check (weekday between 0 and 6),
  start_min smallint not null,
  end_min   smallint not null,
  check (end_min > start_min)
);

create table public.bookings (
  id           uuid primary key default gen_random_uuid(),
  tutor_id     uuid not null references public.tutor_profiles(user_id),
  student_id   uuid not null references public.profiles(id),
  subject_id   uuid references public.subjects(id),
  starts_at    timestamptz not null,
  duration_min smallint not null default 60 check (duration_min between 30 and 240),
  note         text check (char_length(note) <= 1000),
  status       text not null default 'requested'
               check (status in ('requested','accepted','declined','cancelled','completed','no_show')),
  meeting_url  text,
  created_at   timestamptz not null default now()
);

create table public.tutor_reviews (
  booking_id uuid primary key references public.bookings(id),
  tutor_id   uuid not null references public.tutor_profiles(user_id) on delete cascade,
  student_id uuid not null references public.profiles(id),
  stars      smallint not null check (stars between 1 and 5),
  body       text check (char_length(body) <= 1000),
  created_at timestamptz not null default now()
);

-- ── Events ───────────────────────────────────────────────────────────────────

create table public.events (
  id                  uuid primary key default gen_random_uuid(),
  organizer_id        uuid not null references public.profiles(id),
  university_id       uuid references public.universities(id),
  type                text not null check (type in ('university','hackathon','seminar','competition','workshop')),
  title               text not null check (char_length(title) between 3 and 150),
  description         text not null check (char_length(description) between 10 and 10000),
  cover_path          text,
  venue               text not null check (char_length(venue) between 2 and 200),
  map_url             text,
  starts_at           timestamptz not null,
  ends_at             timestamptz,
  capacity            integer check (capacity > 0),
  registrations_count integer not null default 0,
  status              text not null default 'published'
                      check (status in ('draft','published','cancelled','completed')),
  created_at          timestamptz not null default now()
);

create table public.event_registrations (
  id            uuid primary key default gen_random_uuid(),
  event_id      uuid not null references public.events(id) on delete cascade,
  user_id       uuid not null references public.profiles(id) on delete cascade,
  ticket_code   text not null unique,
  checked_in_at timestamptz,
  created_at    timestamptz not null default now(),
  unique (event_id, user_id)
);

-- ── Indexes ──────────────────────────────────────────────────────────────────

create index on public.jobs (status, type, created_at desc);
create index jobs_search on public.jobs using gin (search_tsv);
create index on public.jobs (company_id);
create index on public.job_applications (job_id, created_at desc);
create index on public.job_applications (user_id, created_at desc);
create index on public.resumes (user_id, created_at desc);
create index on public.tutor_profiles (is_active, avg_rating desc);
create index on public.bookings (tutor_id, starts_at desc);
create index on public.bookings (student_id, starts_at desc);
create index on public.events (status, starts_at);
create index on public.event_registrations (user_id, created_at desc);

-- ── Counter / rating triggers ────────────────────────────────────────────────

create or replace function public.sync_job_applications()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  update public.jobs
    set applications_count = greatest(
      applications_count + case when tg_op = 'INSERT' then 1 else -1 end, 0)
  where id = coalesce(new.job_id, old.job_id);
  return null;
end $$;

create trigger job_applications_counter
  after insert or delete on public.job_applications
  for each row execute function public.sync_job_applications();

create or replace function public.sync_tutor_reviews()
returns trigger language plpgsql security definer set search_path = public as $$
declare tid uuid;
begin
  tid := coalesce(new.tutor_id, old.tutor_id);
  update public.tutor_profiles set
    reviews_count = (select count(*) from public.tutor_reviews where tutor_id = tid),
    avg_rating = coalesce((select round(avg(stars)::numeric, 1)
                           from public.tutor_reviews where tutor_id = tid), 0)
  where user_id = tid;
  return null;
end $$;

create trigger tutor_reviews_counter
  after insert or update or delete on public.tutor_reviews
  for each row execute function public.sync_tutor_reviews();

create or replace function public.sync_tutor_sessions()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.status = 'completed' and old.status <> 'completed' then
    update public.tutor_profiles set sessions_count = sessions_count + 1
    where user_id = new.tutor_id;
  end if;
  return null;
end $$;

create trigger bookings_sessions_counter
  after update on public.bookings
  for each row execute function public.sync_tutor_sessions();

create or replace function public.sync_event_registrations()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  update public.events
    set registrations_count = greatest(
      registrations_count + case when tg_op = 'INSERT' then 1 else -1 end, 0)
  where id = coalesce(new.event_id, old.event_id);
  return null;
end $$;

create trigger event_registrations_counter
  after insert or delete on public.event_registrations
  for each row execute function public.sync_event_registrations();

-- ── RLS ──────────────────────────────────────────────────────────────────────

alter table public.companies           enable row level security;
alter table public.jobs                enable row level security;
alter table public.resumes             enable row level security;
alter table public.job_applications    enable row level security;
alter table public.tutor_profiles      enable row level security;
alter table public.tutor_subjects      enable row level security;
alter table public.tutor_availability  enable row level security;
alter table public.bookings            enable row level security;
alter table public.tutor_reviews       enable row level security;
alter table public.events              enable row level security;
alter table public.event_registrations enable row level security;

-- Companies
create policy "companies read" on public.companies for select using (true);
create policy "companies create" on public.companies for insert
  with check (created_by = auth_uid() and public.is_full_user());
create policy "companies update own" on public.companies for update
  using (created_by = auth_uid()) with check (created_by = auth_uid());

revoke update on public.companies from anon, authenticated;
grant update (name, logo_url, about, website, city) on public.companies to authenticated;

-- Jobs
create policy "jobs read" on public.jobs for select
  using (status = 'open'
         or exists (select 1 from public.companies c
                    where c.id = jobs.company_id and c.created_by = auth_uid()));
create policy "jobs create" on public.jobs for insert
  with check (public.is_full_user()
              and exists (select 1 from public.companies c
                          where c.id = jobs.company_id and c.created_by = auth_uid()));
create policy "jobs update own" on public.jobs for update
  using (exists (select 1 from public.companies c
                 where c.id = jobs.company_id and c.created_by = auth_uid()));

revoke insert, update on public.jobs from anon, authenticated;
grant insert (company_id, title, description, type, city, salary_min, salary_max,
              salary_currency, department_ids, apply_url, expires_at)
  on public.jobs to authenticated;
grant update (title, description, type, city, salary_min, salary_max,
              salary_currency, apply_url, status, expires_at)
  on public.jobs to authenticated;

-- Resumes: strictly private to their owner
create policy "resumes own" on public.resumes for select using (user_id = auth_uid());
create policy "resumes insert" on public.resumes for insert
  with check (user_id = auth_uid() and public.is_full_user());
create policy "resumes delete" on public.resumes for delete using (user_id = auth_uid());

-- Applications: applicant + the job's poster can read; only poster moves status
create policy "applications read" on public.job_applications for select
  using (user_id = auth_uid()
         or exists (select 1 from public.jobs j join public.companies c on c.id = j.company_id
                    where j.id = job_applications.job_id and c.created_by = auth_uid()));
create policy "applications insert" on public.job_applications for insert
  with check (user_id = auth_uid() and public.is_full_user()
              and exists (select 1 from public.jobs j
                          where j.id = job_applications.job_id and j.status = 'open'));
create policy "applications status by poster" on public.job_applications for update
  using (exists (select 1 from public.jobs j join public.companies c on c.id = j.company_id
                 where j.id = job_applications.job_id and c.created_by = auth_uid()));
create policy "applications withdraw" on public.job_applications for delete
  using (user_id = auth_uid());

revoke update on public.job_applications from anon, authenticated;
grant update (status) on public.job_applications to authenticated;

-- Tutor profiles
create policy "tutors read" on public.tutor_profiles for select
  using (is_active or user_id = auth_uid());
create policy "tutors upsert self" on public.tutor_profiles for insert
  with check (user_id = auth_uid() and public.is_full_user());
create policy "tutors update self" on public.tutor_profiles for update
  using (user_id = auth_uid()) with check (user_id = auth_uid());

revoke insert, update on public.tutor_profiles from anon, authenticated;
grant insert (user_id, headline, about, hourly_rate, currency, mode, city, is_active)
  on public.tutor_profiles to authenticated;
grant update (headline, about, hourly_rate, currency, mode, city, is_active)
  on public.tutor_profiles to authenticated;

create policy "tutor subjects read" on public.tutor_subjects for select using (true);
create policy "tutor subjects own" on public.tutor_subjects for insert
  with check (tutor_id = auth_uid());
create policy "tutor subjects delete" on public.tutor_subjects for delete
  using (tutor_id = auth_uid());

create policy "availability read" on public.tutor_availability for select using (true);
create policy "availability own insert" on public.tutor_availability for insert
  with check (tutor_id = auth_uid());
create policy "availability own delete" on public.tutor_availability for delete
  using (tutor_id = auth_uid());

-- Bookings: both sides read; student requests; either side updates status
-- (client enforces sensible transitions; low-stakes data).
create policy "bookings read" on public.bookings for select
  using (student_id = auth_uid() or tutor_id = auth_uid());
create policy "bookings request" on public.bookings for insert
  with check (student_id = auth_uid() and public.is_full_user() and status = 'requested'
              and tutor_id <> auth_uid());
create policy "bookings update" on public.bookings for update
  using (student_id = auth_uid() or tutor_id = auth_uid());

revoke insert, update on public.bookings from anon, authenticated;
grant insert (tutor_id, student_id, subject_id, starts_at, duration_min, note)
  on public.bookings to authenticated;
grant update (status, meeting_url) on public.bookings to authenticated;

-- Reviews: only the student of a completed booking, once (PK = booking)
create policy "reviews read" on public.tutor_reviews for select using (true);
create policy "reviews insert" on public.tutor_reviews for insert
  with check (
    student_id = auth_uid()
    and exists (select 1 from public.bookings b
                where b.id = tutor_reviews.booking_id
                  and b.student_id = auth_uid()
                  and b.tutor_id = tutor_reviews.tutor_id
                  and b.status = 'completed')
  );

-- Events
create policy "events read" on public.events for select
  using (status in ('published','completed') or organizer_id = auth_uid());
create policy "events create" on public.events for insert
  with check (organizer_id = auth_uid() and public.is_full_user());
create policy "events update own" on public.events for update
  using (organizer_id = auth_uid()) with check (organizer_id = auth_uid());

revoke insert, update on public.events from anon, authenticated;
grant insert (organizer_id, university_id, type, title, description, cover_path,
              venue, map_url, starts_at, ends_at, capacity)
  on public.events to authenticated;
grant update (title, description, cover_path, venue, map_url, starts_at, ends_at,
              capacity, status)
  on public.events to authenticated;

-- Registrations: created ONLY by the event-tickets Edge Function (HMAC codes).
create policy "registrations read" on public.event_registrations for select
  using (user_id = auth_uid()
         or exists (select 1 from public.events e
                    where e.id = event_registrations.event_id and e.organizer_id = auth_uid()));
create policy "registrations cancel own" on public.event_registrations for delete
  using (user_id = auth_uid()
         and exists (select 1 from public.events e
                     where e.id = event_registrations.event_id and e.starts_at > now()));

-- ── Storage ──────────────────────────────────────────────────────────────────

-- Private resumes; a job poster may read files attached to applications
-- on their jobs (matched via the denormalized resume_path).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('resumes', 'resumes', false, 10485760, array[
  'application/pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
])
on conflict (id) do nothing;

create policy "resumes owner write"
  on storage.objects for insert
  with check (bucket_id = 'resumes' and (storage.foldername(name))[1] = auth.uid()::text);

create policy "resumes owner or poster read"
  on storage.objects for select
  using (bucket_id = 'resumes' and (
    (storage.foldername(name))[1] = auth.uid()::text
    or exists (select 1 from public.job_applications ja
               join public.jobs j on j.id = ja.job_id
               join public.companies c on c.id = j.company_id
               where ja.resume_path = storage.objects.name
                 and c.created_by = auth.uid())
  ));

create policy "resumes owner delete"
  on storage.objects for delete
  using (bucket_id = 'resumes' and (storage.foldername(name))[1] = auth.uid()::text);

-- Public event covers
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('event-covers', 'event-covers', true, 5242880, array['image/jpeg','image/png','image/webp'])
on conflict (id) do nothing;

create policy "event-covers public read"
  on storage.objects for select
  using (bucket_id = 'event-covers');

create policy "event-covers owner write"
  on storage.objects for insert
  with check (bucket_id = 'event-covers' and (storage.foldername(name))[1] = auth.uid()::text);

create policy "event-covers owner delete"
  on storage.objects for delete
  using (bucket_id = 'event-covers' and (storage.foldername(name))[1] = auth.uid()::text);
