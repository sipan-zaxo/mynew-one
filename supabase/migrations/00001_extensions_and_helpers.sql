-- UniHub 00001 — extensions & shared helpers
-- Source of truth for schema is this migrations folder (docs/03-database-schema.md).

create extension if not exists pgcrypto;
create extension if not exists pg_trgm;
create extension if not exists vector;
create extension if not exists moddatetime schema extensions;

-- Current user id shorthand used across RLS policies.
create or replace function public.auth_uid()
returns uuid
language sql stable
as $$ select auth.uid() $$;
