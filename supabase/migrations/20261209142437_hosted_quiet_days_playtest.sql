-- Apply only to the approved restore TEST project.
create schema if not exists private;

create table private.quiet_days_playtest_writer (
  singleton boolean primary key default true check (singleton),
  token_hash bytea not null check (octet_length(token_hash) = 32)
);
alter table private.quiet_days_playtest_writer enable row level security;
revoke all on private.quiet_days_playtest_writer from public, anon, authenticated, service_role;

grant select on public.treasury_quiet_days_test, public.treasury_quiet_days_weeks to authenticated;
create policy quiet_days_enrollment_read on public.treasury_quiet_days_test
  for select to authenticated using (owner_id = (select auth.uid()) and not public.finance_caller_is_companion());
create policy quiet_days_weeks_read on public.treasury_quiet_days_weeks
  for select to authenticated using (owner_id = (select auth.uid()) and not public.finance_caller_is_companion());

-- A receipt requires the owner's live Auth session and the server-only playtest
-- writer. The writer cannot access tables, enroll users, or target another account.
create function public.finance_quiet_days_finish_playtest(
  p_writer text, p_week date, p_tier integer, p_main boolean, p_recovery boolean,
  p_next_tier integer
) returns jsonb
language plpgsql security definer
set search_path = ''
set "request.jwt.claim.role" = 'service_role'
as $$
declare
  v_owner uuid := auth.uid();
begin
  if v_owner is null or public.finance_caller_is_companion()
    or not exists (
      select 1 from auth.users where id = v_owner
        and raw_app_meta_data @> '{"life_ascension_playtest":true}'::jsonb
    )
    or p_writer is null or p_writer !~ '^[a-f0-9]{64}$'
    or not exists (
      select 1 from private.quiet_days_playtest_writer
      where token_hash = pg_catalog.sha256(pg_catalog.convert_to(p_writer, 'UTF8'))
    )
  then raise exception 'Quiet Days writer authorization required' using errcode = '42501'; end if;

  if not exists (
    select 1 from public.finance_treasury_sync_coverage
    where owner_id = v_owner and date_from = p_week and date_through = p_week + 6
      and account_labels = array['Synthetic Quiet Days']::text[]
  ) then raise exception 'Quiet Days synthetic evidence required' using errcode = '42501'; end if;

  return public.finance_quiet_days_finish_test(v_owner, p_week, p_tier, p_main, p_recovery, p_next_tier);
end $$;

revoke all on function public.finance_quiet_days_finish_playtest(text,date,integer,boolean,boolean,integer) from public, anon, service_role;
grant execute on function public.finance_quiet_days_finish_playtest(text,date,integer,boolean,boolean,integer) to authenticated;
notify pgrst, 'reload schema';
