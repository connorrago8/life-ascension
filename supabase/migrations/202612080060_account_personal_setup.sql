-- TEST only. Additive and reversible: one new table, no changes to existing rows.
-- Connor's personal setup (payday schedule, finance briefing, Lights Out, Izzy labels,
-- Finance Director) stays on for accounts that existed before this change.
-- Accounts created afterwards start clean. Missing row = clean account.
create table if not exists public.account_setup (
  owner_id uuid primary key references auth.users(id) on delete cascade,
  personal_setup boolean not null default false,
  created_at timestamptz not null default now()
);

alter table public.account_setup enable row level security;

drop policy if exists account_setup_select_own on public.account_setup;
create policy account_setup_select_own on public.account_setup
  for select to authenticated using (owner_id = (select auth.uid()));

revoke all on public.account_setup from anon;
revoke all on public.account_setup from authenticated;
grant select on public.account_setup to authenticated;

insert into public.account_setup (owner_id, personal_setup)
select u.id, true from auth.users u
where u.created_at < timestamptz '2026-12-08 00:00:00+00'
on conflict (owner_id) do nothing;
