-- Local rehearsal stand-ins for Supabase platform objects. Not a migration.
create schema if not exists extensions;
create extension if not exists pgcrypto with schema extensions;
create extension if not exists "uuid-ossp" with schema extensions;
-- alter database <db> set search_path = "$user", public, extensions;
set search_path = "$user", public, extensions;
alter table auth.users add column if not exists email text, add column if not exists raw_user_meta_data jsonb,
  add column if not exists raw_app_meta_data jsonb, add column if not exists updated_at timestamptz,
  add column if not exists last_sign_in_at timestamptz, add column if not exists email_confirmed_at timestamptz,
  add column if not exists is_anonymous boolean default false, add column if not exists deleted_at timestamptz;
create schema if not exists storage;
create table if not exists storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[], owner uuid, created_at timestamptz default now(), updated_at timestamptz default now());
create table if not exists storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text references storage.buckets(id), name text, owner uuid, owner_id text, metadata jsonb, created_at timestamptz default now(), updated_at timestamptz default now());
alter table storage.objects enable row level security;
create or replace function storage.foldername(name text) returns text[] language sql immutable as $$ select (string_to_array(name, '/'))[1:array_length(string_to_array(name, '/'),1)-1] $$;
grant usage on schema storage, extensions to anon, authenticated, service_role;
do $$ begin if not exists (select 1 from pg_publication where pubname='supabase_realtime') then create publication supabase_realtime; end if; end $$;
