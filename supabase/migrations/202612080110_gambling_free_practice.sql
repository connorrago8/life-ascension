-- TEST only. Coverage is recorded by a trusted source after reconciling the full
-- set of funding accounts. A transaction import, even an empty one, is not coverage.
create table public.finance_practice_coverage (
  owner_id uuid not null references auth.users(id) on delete cascade,
  statement_day date not null,
  verified_at timestamptz not null default pg_catalog.now(),
  primary key (owner_id, statement_day)
);

create table public.finance_gambling_practice (
  owner_id uuid not null references auth.users(id) on delete cascade,
  week_start date not null,
  statement_day date not null,
  instance_id uuid references public.quest_instances(id) on delete set null,
  awarded_at timestamptz,
  primary key (owner_id, week_start)
);

alter table public.finance_practice_coverage enable row level security;
alter table public.finance_gambling_practice enable row level security;
revoke all on public.finance_practice_coverage, public.finance_gambling_practice from public, anon, authenticated;
grant select, insert, update, delete on public.finance_practice_coverage to service_role;

create function public.finance_gambling_practice_check(p_schedule boolean default false)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare
  v_owner uuid := auth.uid();
  v_today date := (pg_catalog.now() at time zone 'America/Chicago')::date;
  v_week date;
  v_row public.finance_gambling_practice%rowtype;
  v_status text;
  v_xp integer := 0;
  v_quest uuid;
  v_instance uuid;
  v_receipt jsonb;
begin
  if v_owner is null or public.finance_caller_is_companion() then
    raise exception 'Finance is owner-only' using errcode = '42501';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('gambling-practice:' || v_owner::text, 0));
  v_week := public.quest_week_start(v_today + 1);
  if p_schedule then
    insert into public.finance_gambling_practice (owner_id, week_start, statement_day)
    values (v_owner, v_week, v_today + 1)
    on conflict (owner_id, week_start) do nothing;
  end if;
  select * into v_row from public.finance_gambling_practice
    where owner_id = v_owner order by statement_day desc limit 1;
  if not found then return jsonb_build_object('status', 'ready', 'can_schedule', true); end if;

  if v_row.awarded_at is not null or exists (
    select 1 from public.finance_xp_awards a where a.owner_id = v_owner
      and a.rule_id = 'gambling_practice' and a.period_key = v_row.week_start::text and a.fingerprint = 'verified'
  ) then
    v_status := 'complete';
  elsif v_row.statement_day >= v_today then
    v_status := 'scheduled';
  elsif exists (select 1 from public.finance_transactions t
    where t.owner_id = v_owner and t.posted_on = v_row.statement_day and t.amount < 0 and not t.pending
      and pg_catalog.lower(pg_catalog.btrim(t.category)) ~ '^(sportsbook|sports betting|gambling)( deposit| purchase)?$') then
    v_status := 'activity_found';
  elsif not exists (select 1 from public.finance_practice_coverage c
    where c.owner_id = v_owner and c.statement_day = v_row.statement_day
      and c.verified_at >= (v_row.statement_day + 1)::timestamp at time zone 'America/Chicago') then
    v_status := 'data_missing';
  elsif exists (select 1 from public.finance_transactions t
    where t.owner_id = v_owner and t.posted_on = v_row.statement_day and t.amount < 0
      and (pg_catalog.lower(pg_catalog.btrim(t.category)) in ('uncategorized', 'unclassified', 'unknown', '')
        or (t.pending and pg_catalog.lower(pg_catalog.btrim(t.category)) ~ '^(sportsbook|sports betting|gambling)( deposit| purchase)?$'))) then
    v_status := 'pending_verification';
  else
    insert into public.quests(owner_id, title, domain, cadence, scheduled_for, quest_type)
    values (v_owner, 'Gambling-free practice', 'finance', 'once', public.quest_today(), 'scheduled')
    returning id into v_quest;
    insert into public.quest_instances(owner_id, quest_id, due_date)
    values (v_owner, v_quest, public.quest_today())
    returning id into v_instance;
    v_receipt := public.set_quest_instance_status_v2(v_instance, 'complete');
    v_xp := coalesce((v_receipt->>'xp_awarded')::integer, 0);
    if v_xp <= 0 or public.finance_grant_award(v_owner, 'gambling_practice', v_row.week_start::text, 'verified', v_xp) <> v_xp then
      raise exception 'Practice XP was not confirmed';
    end if;
    update public.finance_gambling_practice set instance_id = v_instance, awarded_at = pg_catalog.now()
    where owner_id = v_owner and week_start = v_row.week_start;
    v_status := 'complete';
  end if;
  return jsonb_build_object('status', v_status, 'statement_day', v_row.statement_day,
    'can_schedule', v_row.week_start < v_week and v_status in ('complete', 'activity_found', 'data_missing', 'pending_verification'),
    'xp_awarded', v_xp);
end
$$;
revoke all on function public.finance_gambling_practice_check(boolean) from public, anon;
grant execute on function public.finance_gambling_practice_check(boolean) to authenticated;
