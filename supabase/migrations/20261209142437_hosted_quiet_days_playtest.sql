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

create or replace function private.finance_treasury_record_result(
  p_owner uuid,p_key text,p_period_start date,p_period_end date,p_status text,p_xp integer
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_def public.treasury_quest_defs%rowtype;
  v_existing public.treasury_quest_results%rowtype; v_quest uuid; v_instance uuid; v_ledger uuid; v_awarded integer := 0;
begin
  if p_owner is null or p_period_start is null or p_period_end is null or p_period_end < p_period_start
    or p_status not in ('data_missing','pending_verification','matched','not_matched','paused')
    or p_xp is null or p_xp < 0 or p_xp > 250 then raise exception 'Invalid Treasury result' using errcode = '22023'; end if;
  select * into v_def from public.treasury_quest_defs where owner_id=p_owner and quest_key=p_key;
  if not found then raise exception 'Treasury quest not found' using errcode = '22023'; end if;
  if v_def.paused or not v_def.active then p_status := 'paused'; p_xp := 0; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('treasury-result:'||p_owner::text||':'||p_key||':'||p_period_start::text,0));
  select * into v_existing from public.treasury_quest_results where owner_id=p_owner and quest_key=p_key and period_start=p_period_start for update;
  if not found then
    insert into public.treasury_quest_results(owner_id,quest_key,period_start,period_end,status,xp_awarded,definition_version)
    values(p_owner,p_key,p_period_start,p_period_end,p_status,0,v_def.version) returning * into v_existing;
  end if;
  if v_existing.xp_awarded > 0 then
    update public.treasury_quest_results set status=p_status,period_end=p_period_end,updated_at=pg_catalog.now()
    where owner_id=p_owner and quest_key=p_key and period_start=p_period_start;
    return pg_catalog.jsonb_build_object('status',p_status,'xp_awarded',0,'already',true);
  end if;
  if p_status='matched' and p_xp>0 then
    insert into public.quests(owner_id,title,domain,cadence,scheduled_for,quest_type,description)
    values(p_owner,v_def.name,'finance','once',p_period_end,'scheduled',v_def.description)
    returning id into v_quest;
    insert into public.quest_instances(owner_id,quest_id,due_date,status,completed_at)
    values(p_owner,v_quest,p_period_end,'completed',pg_catalog.now()) returning id into v_instance;
    insert into public.xp_ledger(owner_id,instance_id,amount,base_amount,streak_fire,first_of_day)
    values(p_owner,v_instance,p_xp,p_xp,0,true) on conflict(instance_id) do nothing returning id into v_ledger;
    if v_ledger is not null then
      insert into public.quest_events(owner_id,instance_id,event_type) values(p_owner,v_instance,'completed');
      v_awarded := p_xp;
    end if;
  end if;
  update public.treasury_quest_results set status=p_status,xp_awarded=greatest(xp_awarded,v_awarded),
    definition_version=v_def.version,quest_instance_id=coalesce(quest_instance_id,v_instance),updated_at=pg_catalog.now()
  where owner_id=p_owner and quest_key=p_key and period_start=p_period_start;
  return pg_catalog.jsonb_build_object('status',p_status,'xp_awarded',v_awarded,'already',v_awarded=0);
end $$;
revoke all on function private.finance_treasury_record_result(uuid,text,date,date,text,integer) from public, anon, authenticated, service_role;

create or replace function public.finance_treasury_record_result(
  p_owner uuid, p_key text, p_period_start date, p_period_end date, p_status text, p_xp integer
) returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  if coalesce(
    nullif(pg_catalog.current_setting('request.jwt.claim.role', true), ''),
    nullif(pg_catalog.current_setting('request.jwt.claims', true), '')::jsonb->>'role'
  ) is distinct from 'service_role'
  then raise exception 'Service role required' using errcode = '42501'; end if;
  return private.finance_treasury_record_result(p_owner, p_key, p_period_start, p_period_end, p_status, p_xp);
end $$;
revoke all on function public.finance_treasury_record_result(uuid,text,date,date,text,integer) from public, anon, authenticated;
grant execute on function public.finance_treasury_record_result(uuid,text,date,date,text,integer) to service_role;

create or replace function public.finance_quiet_days_finish_test(
  p_owner uuid, p_week date, p_tier integer, p_main boolean, p_recovery boolean, p_next_tier integer
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_progress public.treasury_quiet_days_test%rowtype;
  v_week public.treasury_quiet_days_weeks%rowtype;
  v_result jsonb;
  v_latest date := date_trunc('week', (now() at time zone 'America/Chicago') - interval '5 hours')::date - 7;
begin
  select * into v_progress from public.treasury_quiet_days_test where owner_id = p_owner for update;
  if not found or exists (
    select 1 from public.companion_bonds where companion_id = p_owner and status = 'active'
  ) then raise exception 'Quiet Days owner required' using errcode = '42501'; end if;

  if p_week is distinct from v_latest or p_week < v_progress.eligible_from then
    raise exception 'Quiet Days week is not eligible' using errcode = '22023';
  end if;
  select * into v_week from public.treasury_quiet_days_weeks where owner_id = p_owner and start_date = p_week;
  if found then return to_jsonb(v_week) - 'owner_id'; end if;

  if p_tier is distinct from v_progress.tier or p_next_tier is null
    or p_next_tier not between p_tier and least(p_tier + 1, 4)
    or p_main is null or p_recovery is null or (p_main and p_recovery)
  then raise exception 'Invalid Quiet Days result' using errcode = '22023'; end if;

  if p_main then
    insert into public.treasury_quest_defs (owner_id, quest_key, name, description, cadence, rule_type, xp)
    values (p_owner, 'quiet_days_weekly_test', 'Quiet Days', 'Verified weekly Quiet Days', 'weekly', 'spend_under', 15)
    on conflict (owner_id, quest_key) do nothing;
    v_result := private.finance_treasury_record_result(p_owner, 'quiet_days_weekly_test', p_week, p_week + 6, 'matched', 15);
    if (v_result->>'xp_awarded')::integer is distinct from 15 and not exists (
      select 1 from public.treasury_quest_results r
      join public.xp_ledger x on x.instance_id = r.quest_instance_id and x.owner_id = r.owner_id
      where r.owner_id = p_owner and r.quest_key = 'quiet_days_weekly_test'
        and r.period_start = p_week and r.xp_awarded = 15 and x.amount = 15
    ) then raise exception 'Quiet Days XP receipt was not created'; end if;
  end if;

  insert into public.treasury_quiet_days_weeks (owner_id, start_date, tier, main, recovery, xp)
  values (p_owner, p_week, p_tier, p_main, p_recovery, case when p_main then 15 else 0 end)
  returning * into v_week;
  update public.treasury_quiet_days_test set tier = p_next_tier, mastery_tier = greatest(mastery_tier, p_next_tier)
  where owner_id = p_owner;
  return to_jsonb(v_week) - 'owner_id';
end $$;

revoke all on function public.finance_quiet_days_finish_test(uuid,date,integer,boolean,boolean,integer) from public, anon, authenticated;
grant execute on function public.finance_quiet_days_finish_test(uuid,date,integer,boolean,boolean,integer) to service_role;

-- A receipt requires the owner's live Auth session and the server-only playtest
-- writer. The writer cannot access tables, enroll users, or target another account.
create function public.finance_quiet_days_finish_playtest(
  p_writer text, p_week date, p_tier integer, p_main boolean, p_recovery boolean,
  p_next_tier integer
) returns jsonb
language plpgsql security definer
set search_path = ''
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
