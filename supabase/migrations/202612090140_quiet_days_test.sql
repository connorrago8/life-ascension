-- Apply only to disposable TEST. Enrollment is provisioned by the fixture operator.
create table public.treasury_quiet_days_test (
  owner_id uuid primary key references auth.users(id) on delete cascade,
  eligible_from date not null check (extract(isodow from eligible_from) = 1),
  tier integer not null default 2 check (tier between 1 and 4),
  mastery_tier integer not null default 2 check (mastery_tier between tier and 4)
);

create table public.treasury_quiet_days_weeks (
  owner_id uuid not null references public.treasury_quiet_days_test(owner_id) on delete cascade,
  start_date date not null check (extract(isodow from start_date) = 1),
  tier integer not null check (tier between 1 and 4),
  main boolean not null,
  recovery boolean not null,
  xp integer not null check (xp in (0, 15)),
  primary key (owner_id, start_date)
);

alter table public.treasury_quiet_days_test enable row level security;
alter table public.treasury_quiet_days_weeks enable row level security;
revoke all on public.treasury_quiet_days_test, public.treasury_quiet_days_weeks from public, anon, authenticated;
grant select, insert, update on public.treasury_quiet_days_test, public.treasury_quiet_days_weeks to service_role;

create function public.finance_quiet_days_finish_test(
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
    v_result := public.finance_treasury_record_result(p_owner, 'quiet_days_weekly_test', p_week, p_week + 6, 'matched', 15);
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
notify pgrst, 'reload schema';
