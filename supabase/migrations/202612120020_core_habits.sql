-- Core Habits (TEST first: njqwwimzrsunheehnnnt). Do NOT apply to production (ugcvhmrriazbbymjxvch) without Connor's approval.
--
-- Seven habits as tiered quests: Exercise, Sleep, Reading, New skill, Friends, Gratitude, Savings.
-- Each starts at a small tier 1 and climbs toward the full target. Additive and reversible:
--   rollback = supabase/rollbacks/202612120020_core_habits_down.sql (keeps every XP row already earned).
--
-- Progression mirrors the Health specialist stages and the level curve:
--   * period = game week (Monday 05:00 Chicago) or, for savings, calendar month; slot = one game day (savings: the month)
--   * a slot qualifies at the tier's amount; a period is met at the tier's goal of qualifying slots
--   * tier = best of (all-time best run of met periods) and (habit level, same curve as the character on this
--     habit's own XP). A tier never goes down. A tier-up applies from the next period.
--   * XP is paid once per slot (first goal slots of a period) plus a bonus when the period is met. Never negative.
--   * XP goes through quests -> quest_instances -> xp_ledger like golf and Treasury, so lifetime XP and levels see it.
-- Overlaps (docs/core-habits.md): Exercise pays only its weekly bonus because Move 20, golf rounds and device activity
-- already pay for the movement; they feed Exercise as evidence only. Sleep rewards hours, Lights Out rewards bedtime.
-- Auto hooks read optional tables (golf_rounds, activity_days, whoop_*) only when they exist, so this applies on main
-- alone and picks up the open branches after they merge. Manual and journal logs use core_habits_log(source).
-- Owner only. Companion (Izzy) sessions are refused. Values are whole numbers; no dollar amounts are stored.
-- Thresholds are seeded from lib/habits/config.ts (node scripts/habits-config-sql.mjs).

create schema if not exists private;

create table private.core_habit_settings (
  id boolean primary key default true check (id),
  golf_round_minutes integer not null check (golf_round_minutes between 1 and 600),
  move20_minutes integer not null check (move20_minutes between 1 and 600),
  income_category_pattern text not null check (char_length(income_category_pattern) between 1 and 200),
  savings_category_pattern text not null check (char_length(savings_category_pattern) between 1 and 200),
  lookback_days integer not null check (lookback_days between 0 and 6)
);
create table private.core_habit_defs (
  habit_key text primary key check (habit_key ~ '^[a-z][a-z_]{1,23}$'),
  title text not null check (char_length(title) between 1 and 40),
  cadence text not null check (cadence in ('week', 'month')),
  slot_mode text not null check (slot_mode in ('sum', 'max')),
  max_amount integer check (max_amount is null or max_amount > 0),
  max_log integer not null check (max_log between 1 and 100000),
  domain text not null check (domain in ('physical_health', 'personal_growth', 'relationships', 'mental_health', 'finance'))
);
create table private.core_habit_tiers (
  habit_key text not null references private.core_habit_defs(habit_key) on delete cascade,
  tier smallint not null check (tier between 1 and 8),
  amount integer not null check (amount between 1 and 100000),
  goal integer not null check (goal between 1 and 31),
  event_xp integer not null check (event_xp between 0 and 50),
  bonus_xp integer not null check (bonus_xp between 0 and 100),
  unlock_run integer not null check (unlock_run >= 0),
  unlock_habit_level integer not null check (unlock_habit_level >= 1),
  primary key (habit_key, tier)
);
alter table private.core_habit_settings enable row level security;
alter table private.core_habit_defs enable row level security;
alter table private.core_habit_tiers enable row level security;
revoke all on private.core_habit_settings, private.core_habit_defs, private.core_habit_tiers from public, anon, authenticated, service_role;
comment on table private.core_habit_tiers is
  'Tunable Core Habits tiers. Generated from lib/habits/config.ts: node scripts/habits-config-sql.mjs --retune';

-- BEGIN GENERATED core_habit_seed (node scripts/habits-config-sql.mjs)
insert into private.core_habit_settings (id, golf_round_minutes, move20_minutes, income_category_pattern, savings_category_pattern, lookback_days) values
  (true, 60, 20, 'paycheck|income', 'savings|investment|brokerage|retirement', 2);
insert into private.core_habit_defs (habit_key, title, cadence, slot_mode, max_amount, max_log, domain) values
  ('exercise', 'Exercise', 'week', 'sum', null, 600, 'physical_health'),
  ('sleep', 'Sleep', 'week', 'max', 540, 960, 'physical_health'),
  ('reading', 'Reading', 'week', 'sum', null, 1000, 'personal_growth'),
  ('skill', 'New skill', 'week', 'max', null, 1, 'personal_growth'),
  ('friends', 'Friends', 'week', 'max', null, 1, 'relationships'),
  ('gratitude', 'Gratitude', 'week', 'max', null, 10, 'mental_health'),
  ('savings', 'Savings', 'month', 'max', null, 100, 'finance');
insert into private.core_habit_tiers (habit_key, tier, amount, goal, event_xp, bonus_xp, unlock_run, unlock_habit_level) values
  ('exercise', 1, 10, 3, 0, 6, 0, 1),
  ('exercise', 2, 15, 4, 0, 8, 2, 3),
  ('exercise', 3, 20, 5, 0, 10, 4, 5),
  ('exercise', 4, 30, 6, 0, 14, 8, 8),
  ('sleep', 1, 390, 4, 2, 4, 0, 1),
  ('sleep', 2, 420, 4, 2, 6, 2, 3),
  ('sleep', 3, 420, 5, 3, 8, 4, 5),
  ('sleep', 4, 420, 6, 3, 10, 8, 8),
  ('reading', 1, 10, 3, 2, 4, 0, 1),
  ('reading', 2, 20, 4, 2, 6, 2, 3),
  ('reading', 3, 35, 5, 3, 8, 4, 5),
  ('reading', 4, 50, 6, 3, 12, 8, 8),
  ('skill', 1, 1, 1, 3, 3, 0, 1),
  ('skill', 2, 1, 2, 3, 5, 2, 3),
  ('skill', 3, 1, 3, 3, 8, 4, 5),
  ('friends', 1, 1, 1, 4, 3, 0, 1),
  ('friends', 2, 1, 2, 4, 5, 2, 3),
  ('friends', 3, 1, 3, 4, 8, 4, 5),
  ('gratitude', 1, 1, 3, 2, 3, 0, 1),
  ('gratitude', 2, 1, 5, 2, 5, 2, 3),
  ('gratitude', 3, 3, 5, 3, 7, 4, 5),
  ('gratitude', 4, 3, 6, 3, 10, 8, 8),
  ('savings', 1, 1, 1, 5, 0, 0, 1),
  ('savings', 2, 5, 1, 6, 0, 1, 3),
  ('savings', 3, 10, 1, 8, 0, 2, 5),
  ('savings', 4, 15, 1, 10, 0, 4, 8),
  ('savings', 5, 20, 1, 12, 0, 6, 10);
-- END GENERATED core_habit_seed

create table public.core_habit_state (
  owner_id uuid not null references auth.users(id) on delete cascade,
  habit_key text not null references private.core_habit_defs(habit_key),
  tier smallint not null default 1 check (tier between 1 and 8),
  current_run integer not null default 0 check (current_run >= 0),
  best_run integer not null default 0 check (best_run >= 0),
  last_met_period date,
  xp_total integer not null default 0 check (xp_total >= 0),
  updated_at timestamptz not null default pg_catalog.now(),
  primary key (owner_id, habit_key)
);
create table public.core_habit_periods (
  owner_id uuid not null references auth.users(id) on delete cascade,
  habit_key text not null references private.core_habit_defs(habit_key),
  period_start date not null,
  tier smallint not null check (tier between 1 and 8),
  amount integer not null check (amount >= 1),
  goal integer not null check (goal >= 1),
  max_amount integer,
  qualified_slots integer not null default 0 check (qualified_slots >= 0),
  met boolean not null default false,
  met_at timestamptz,
  xp_awarded integer not null default 0 check (xp_awarded >= 0),
  primary key (owner_id, habit_key, period_start)
);
create table public.core_habit_slots (
  owner_id uuid not null references auth.users(id) on delete cascade,
  habit_key text not null references private.core_habit_defs(habit_key),
  slot_day date not null,
  period_start date not null,
  manual_value integer not null default 0 check (manual_value between 0 and 100000),
  auto_value integer not null default 0 check (auto_value between 0 and 100000),
  auto_source text check (auto_source is null or auto_source in ('move_20', 'golf', 'activity', 'whoop', 'oura', 'monarch')),
  qualified boolean not null default false,
  xp_awarded integer not null default 0 check (xp_awarded >= 0),
  quest_instance_id uuid,
  updated_at timestamptz not null default pg_catalog.now(),
  primary key (owner_id, habit_key, slot_day)
);
create table public.core_habit_logs (
  id uuid primary key default pg_catalog.gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  habit_key text not null references private.core_habit_defs(habit_key),
  slot_day date not null,
  value integer not null check (value between 1 and 100000),
  source text not null check (source in ('manual', 'journal')),
  request_id uuid not null,
  created_at timestamptz not null default pg_catalog.now(),
  unique (owner_id, request_id)
);
create index core_habit_slots_period on public.core_habit_slots (owner_id, habit_key, period_start);

alter table public.core_habit_state enable row level security;
alter table public.core_habit_periods enable row level security;
alter table public.core_habit_slots enable row level security;
alter table public.core_habit_logs enable row level security;
revoke all on public.core_habit_state, public.core_habit_periods, public.core_habit_slots, public.core_habit_logs from public, anon, authenticated;
grant select on public.core_habit_state, public.core_habit_periods, public.core_habit_slots, public.core_habit_logs to authenticated;
create policy core_habit_state_owner on public.core_habit_state
  for select to authenticated using (owner_id = (select auth.uid()) and not public.finance_caller_is_companion());
create policy core_habit_periods_owner on public.core_habit_periods
  for select to authenticated using (owner_id = (select auth.uid()) and not public.finance_caller_is_companion());
create policy core_habit_slots_owner on public.core_habit_slots
  for select to authenticated using (owner_id = (select auth.uid()) and not public.finance_caller_is_companion());
create policy core_habit_logs_owner on public.core_habit_logs
  for select to authenticated using (owner_id = (select auth.uid()) and not public.finance_caller_is_companion());

-- Habit level: same curve as lib/level.ts (level n -> n+1 costs 5 x (n + 1)).
create function private.core_habit_level(p_xp integer) returns integer
language plpgsql immutable set search_path = '' as $$
declare v_level integer := 1;
begin
  while v_level < 1000 and (5 * ((v_level + 1) * (v_level + 2) - 2)) / 2 <= coalesce(p_xp, 0) loop
    v_level := v_level + 1;
  end loop;
  return v_level;
end $$;

create function private.core_habit_period_start(p_cadence text, p_day date) returns date
language sql immutable set search_path = '' as $$
  select case when p_cadence = 'month' then pg_catalog.date_trunc('month', p_day)::date else public.quest_week_start(p_day) end
$$;

create function private.core_habit_prev_period(p_cadence text, p_start date) returns date
language sql immutable set search_path = '' as $$
  select case when p_cadence = 'month' then (p_start - interval '1 month')::date else p_start - 7 end
$$;

-- A connector gate like the Oura and Monarch paths: no row or active = on; shadow and disabled = auto data is ignored.
create function private.core_habit_connector_ok(p_owner uuid, p_connector text) returns boolean
language sql stable set search_path = '' as $$
  select coalesce((select mode = 'active' from private.connector_modes where owner_id = p_owner and connector = p_connector), true)
$$;

-- The one place a habit moves. p_manual adds a manual/journal value, p_auto offers an auto-tracked value.
-- Slot value = greatest(manual, auto): the same action seen by two sources is never added twice.
create function private.core_habit_apply(p_owner uuid, p_habit text, p_day date, p_manual integer, p_auto integer, p_auto_source text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_def private.core_habit_defs%rowtype;
  v_state public.core_habit_state%rowtype;
  v_period public.core_habit_periods%rowtype;
  v_slot public.core_habit_slots%rowtype;
  v_tier private.core_habit_tiers%rowtype;
  v_pstart date;
  v_slot_day date;
  v_manual integer;
  v_auto integer;
  v_source text;
  v_value integer;
  v_now_q boolean;
  v_new_q boolean := false;
  v_met_now boolean := false;
  v_event integer := 0;
  v_bonus integer := 0;
  v_xp integer;
  v_awarded integer := 0;
  v_quest uuid;
  v_instance uuid;
  v_ledger uuid;
  v_old_tier smallint;
  v_new_tier smallint;
  v_run integer;
begin
  select * into v_def from private.core_habit_defs where habit_key = p_habit;
  if not found then raise exception 'Unknown habit' using errcode = '22023'; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('core-habit:' || p_owner::text || ':' || p_habit, 0));
  v_pstart := private.core_habit_period_start(v_def.cadence, p_day);
  v_slot_day := case when v_def.cadence = 'month' then v_pstart else p_day end;

  insert into public.core_habit_state (owner_id, habit_key) values (p_owner, p_habit) on conflict do nothing;
  select * into v_state from public.core_habit_state where owner_id = p_owner and habit_key = p_habit for update;
  v_old_tier := v_state.tier;

  select * into v_period from public.core_habit_periods
    where owner_id = p_owner and habit_key = p_habit and period_start = v_pstart for update;
  if not found then
    select * into v_tier from private.core_habit_tiers where habit_key = p_habit and tier = v_state.tier;
    insert into public.core_habit_periods (owner_id, habit_key, period_start, tier, amount, goal, max_amount)
    values (p_owner, p_habit, v_pstart, v_state.tier, v_tier.amount, v_tier.goal, v_def.max_amount)
    returning * into v_period;
  end if;

  insert into public.core_habit_slots (owner_id, habit_key, slot_day, period_start)
  values (p_owner, p_habit, v_slot_day, v_pstart) on conflict do nothing;
  select * into v_slot from public.core_habit_slots
    where owner_id = p_owner and habit_key = p_habit and slot_day = v_slot_day for update;

  v_manual := v_slot.manual_value;
  if p_manual is not null then
    v_manual := case when v_def.slot_mode = 'sum' then least(v_slot.manual_value + p_manual, 100000)
                     else greatest(v_slot.manual_value, p_manual) end;
  end if;
  -- An auto value is a snapshot from the source, so the latest one replaces the last (a sensor may correct itself).
  v_auto := v_slot.auto_value;
  v_source := v_slot.auto_source;
  if p_auto is not null then
    v_auto := least(p_auto, 100000);
    v_source := p_auto_source;
  end if;
  v_value := greatest(v_manual, v_auto);
  v_now_q := v_value >= v_period.amount and (v_period.max_amount is null or v_value <= v_period.max_amount);

  update public.core_habit_slots
    set manual_value = v_manual, auto_value = v_auto, auto_source = v_source, updated_at = pg_catalog.now()
    where owner_id = p_owner and habit_key = p_habit and slot_day = v_slot_day;

  if v_now_q and not v_slot.qualified then
    v_new_q := true;
    update public.core_habit_slots set qualified = true
      where owner_id = p_owner and habit_key = p_habit and slot_day = v_slot_day;
    update public.core_habit_periods set qualified_slots = qualified_slots + 1
      where owner_id = p_owner and habit_key = p_habit and period_start = v_pstart
      returning * into v_period;
    select * into v_tier from private.core_habit_tiers where habit_key = p_habit and tier = v_period.tier;
    if v_period.qualified_slots <= v_period.goal then v_event := v_tier.event_xp; end if;
    if v_period.qualified_slots >= v_period.goal and not v_period.met then
      v_met_now := true;
      v_bonus := v_tier.bonus_xp;
    end if;
  end if;

  v_xp := v_event + v_bonus;
  if v_xp > 0 then
    insert into public.quests (owner_id, title, domain, cadence, scheduled_for, quest_type, description)
    values (p_owner, 'Core habit: ' || v_def.title, v_def.domain, 'once', p_day, 'scheduled',
      case when v_met_now then 'Weekly goal met.' else 'Habit logged.' end)
    returning id into v_quest;
    insert into public.quest_instances (owner_id, quest_id, due_date, status, completed_at)
    values (p_owner, v_quest, p_day, 'completed', pg_catalog.now()) returning id into v_instance;
    insert into public.xp_ledger (owner_id, instance_id, amount, base_amount, streak_fire, first_of_day)
    values (p_owner, v_instance, v_xp, v_xp, 0, true) on conflict (instance_id) do nothing returning id into v_ledger;
    if v_ledger is not null then
      insert into public.quest_events (owner_id, instance_id, event_type) values (p_owner, v_instance, 'completed');
      v_awarded := v_xp;
      update public.core_habit_slots set xp_awarded = xp_awarded + v_event, quest_instance_id = coalesce(quest_instance_id, v_instance)
        where owner_id = p_owner and habit_key = p_habit and slot_day = v_slot_day;
    end if;
  end if;

  if v_met_now then
    update public.core_habit_periods set met = true, met_at = pg_catalog.now()
      where owner_id = p_owner and habit_key = p_habit and period_start = v_pstart;
    if exists (
      select 1 from public.core_habit_periods
      where owner_id = p_owner and habit_key = p_habit
        and period_start = private.core_habit_prev_period(v_def.cadence, v_pstart) and met
    ) then v_run := v_state.current_run + 1; else v_run := 1; end if;
    v_state.current_run := v_run;
    v_state.best_run := greatest(v_state.best_run, v_run);
    v_state.last_met_period := greatest(coalesce(v_state.last_met_period, v_pstart), v_pstart);
  end if;
  if v_awarded > 0 then
    update public.core_habit_periods set xp_awarded = xp_awarded + v_awarded
      where owner_id = p_owner and habit_key = p_habit and period_start = v_pstart;
    v_state.xp_total := v_state.xp_total + v_awarded;
  end if;

  -- Tier = best of the run path and the habit-level path. Never lower than today.
  select greatest(
    v_state.tier,
    coalesce((select max(tier) from private.core_habit_tiers where habit_key = p_habit and unlock_run <= v_state.best_run), 1),
    coalesce((select max(tier) from private.core_habit_tiers where habit_key = p_habit
              and unlock_habit_level <= private.core_habit_level(v_state.xp_total)), 1))
  into v_new_tier;
  update public.core_habit_state
    set tier = v_new_tier, current_run = v_state.current_run, best_run = v_state.best_run,
        last_met_period = v_state.last_met_period, xp_total = v_state.xp_total, updated_at = pg_catalog.now()
    where owner_id = p_owner and habit_key = p_habit;

  select * into v_period from public.core_habit_periods
    where owner_id = p_owner and habit_key = p_habit and period_start = v_pstart;
  return pg_catalog.jsonb_build_object(
    'habit', p_habit, 'value', v_value, 'qualified', v_now_q, 'newly_qualified', v_new_q,
    'xp_awarded', v_awarded, 'event_xp', v_event, 'bonus_xp', v_bonus,
    'period_tier', v_period.tier, 'qualified_slots', v_period.qualified_slots, 'goal', v_period.goal,
    'period_met', v_period.met, 'met_now', v_met_now,
    'tier', v_new_tier, 'tier_up', v_new_tier > v_old_tier,
    'run', v_state.current_run, 'best_run', v_state.best_run, 'habit_xp', v_state.xp_total);
end $$;
revoke all on function private.core_habit_apply(uuid, text, date, integer, integer, text) from public, anon, authenticated, service_role;
revoke all on function private.core_habit_level(integer), private.core_habit_period_start(text, date),
  private.core_habit_prev_period(text, date), private.core_habit_connector_ok(uuid, text) from public, anon, authenticated, service_role;

-- One tap or typed value. source 'journal' is for the journal parser to feed later; both are self-reported.
create function public.core_habits_log(p_habit text, p_value integer, p_day date, p_request_id uuid, p_source text default 'manual')
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_owner uuid := auth.uid();
  v_def private.core_habit_defs%rowtype;
  v_cfg private.core_habit_settings%rowtype;
  v_today date;
  v_id uuid;
begin
  if v_owner is null then raise exception 'Sign-in required' using errcode = '28000'; end if;
  if public.finance_caller_is_companion() then raise exception 'Core Habits is owner-only' using errcode = '42501'; end if;
  if p_request_id is null or p_day is null or p_value is null or p_source not in ('manual', 'journal') then
    raise exception 'Invalid habit log' using errcode = '22023';
  end if;
  select * into v_def from private.core_habit_defs where habit_key = p_habit;
  if not found then raise exception 'Unknown habit' using errcode = '22023'; end if;
  if p_value < 1 or p_value > v_def.max_log then raise exception 'Value out of range' using errcode = '22023'; end if;
  select * into v_cfg from private.core_habit_settings where id;
  v_today := public.quest_today();
  if p_day > v_today or p_day < v_today - v_cfg.lookback_days then
    raise exception 'Choose today or a recent day' using errcode = '22023';
  end if;
  insert into public.core_habit_logs (owner_id, habit_key, slot_day, value, source, request_id)
  values (v_owner, p_habit, p_day, p_value, p_source, p_request_id)
  on conflict (owner_id, request_id) do nothing returning id into v_id;
  if v_id is null then
    return pg_catalog.jsonb_build_object('ok', true, 'already', true, 'xp_awarded', 0);
  end if;
  return pg_catalog.jsonb_build_object('ok', true, 'already', false) || private.core_habit_apply(v_owner, p_habit, p_day, p_value, null, null);
end $$;
revoke all on function public.core_habits_log(text, integer, date, uuid, text) from public, anon;
grant execute on function public.core_habits_log(text, integer, date, uuid, text) to authenticated;

-- Auto-tracking. Idempotent: call on open. Reads each source only when it exists.
create function public.core_habits_evaluate() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_owner uuid := auth.uid();
  v_cfg private.core_habit_settings%rowtype;
  v_today date;
  v_day date;
  v_val integer;
  v_src text;
  v_n integer;
  v_inc numeric;
  v_sav numeric;
  v_pct integer;
  v_res jsonb;
  v_xp integer := 0;
  v_tier_up text[] := array[]::text[];
  v_sleep_ok boolean;
begin
  if v_owner is null then raise exception 'Sign-in required' using errcode = '28000'; end if;
  if public.finance_caller_is_companion() then raise exception 'Core Habits is owner-only' using errcode = '42501'; end if;
  select * into v_cfg from private.core_habit_settings where id;
  v_today := public.quest_today();
  v_sleep_ok := private.core_habit_connector_ok(v_owner, 'sleep');

  for v_day in select d::date from pg_catalog.generate_series(v_today - v_cfg.lookback_days, v_today, interval '1 day') d loop
    -- Exercise: the best of every movement source. Evidence only; the movement XP is paid by its own quest or source.
    v_val := 0; v_src := null;
    if exists (select 1 from public.life_lever_ticks where owner_id = v_owner and lever_key = 'move_20' and game_day = v_day and kind = 'done')
       or exists (
         select 1 from public.life_daily_levers l
         join public.quest_instances qi on qi.quest_id = l.quest_id and qi.owner_id = l.owner_id
         where l.owner_id = v_owner and l.lever_key = 'move_20' and qi.status = 'completed'
           and public.quest_game_day(qi.completed_at, public.quest_timezone(v_owner)) = v_day) then
      v_val := v_cfg.move20_minutes; v_src := 'move_20';
    end if;
    if pg_catalog.to_regclass('public.golf_rounds') is not null then
      execute 'select count(*) from public.golf_rounds where owner_id = $1 and status = ''saved'' and played_on = $2' into v_n using v_owner, v_day;
      if v_n > 0 and v_cfg.golf_round_minutes > v_val then v_val := v_cfg.golf_round_minutes; v_src := 'golf'; end if;
    end if;
    if v_sleep_ok and pg_catalog.to_regclass('public.activity_days') is not null then
      execute 'select coalesce(max(greatest(coalesce(workout_minutes, 0), coalesce(active_minutes, 0))), 0) from public.activity_days where owner_id = $1 and game_day = $2' into v_n using v_owner, v_day;
      if v_n > v_val then v_val := v_n; v_src := 'activity'; end if;
    end if;
    if v_sleep_ok and pg_catalog.to_regclass('public.whoop_activity_days') is not null then
      execute 'select coalesce(max(coalesce(workout_minutes, 0)), 0) from public.whoop_activity_days where owner_id = $1 and game_day = $2' into v_n using v_owner, v_day;
      if v_n > v_val then v_val := v_n; v_src := 'whoop'; end if;
    end if;
    if v_val > 0 then
      v_res := private.core_habit_apply(v_owner, 'exercise', v_day, null, v_val, v_src);
      v_xp := v_xp + (v_res->>'xp_awarded')::integer;
      if (v_res->>'tier_up')::boolean then v_tier_up := v_tier_up || 'exercise'; end if;
    end if;

    -- Sleep: total minutes asleep from Oura or WHOOP (a different measure than Lights Out's bedtime).
    v_val := 0; v_src := null;
    if v_sleep_ok then
      select coalesce(max(total_sleep_seconds / 60), 0) into v_n from public.oura_sleep_days where owner_id = v_owner and game_day = v_day;
      if v_n > 0 then v_val := v_n; v_src := 'oura'; end if;
      if pg_catalog.to_regclass('public.whoop_sleep_days') is not null then
        execute 'select coalesce(max(total_sleep_seconds / 60), 0) from public.whoop_sleep_days where owner_id = $1 and game_day = $2' into v_n using v_owner, v_day;
        if v_n > v_val then v_val := v_n; v_src := 'whoop'; end if;
      end if;
    end if;
    if v_val > 0 then
      v_res := private.core_habit_apply(v_owner, 'sleep', v_day, null, v_val, v_src);
      v_xp := v_xp + (v_res->>'xp_awarded')::integer;
      if (v_res->>'tier_up')::boolean then v_tier_up := v_tier_up || 'sleep'; end if;
    end if;
  end loop;

  -- Savings: percent of this month's income moved to savings, from synced Monarch rows. Only the percent is kept.
  if private.core_habit_connector_ok(v_owner, 'finance') then
    select coalesce(sum(amount) filter (where amount > 0 and category ~* v_cfg.income_category_pattern), 0),
           coalesce(sum(-amount) filter (where amount < 0 and category ~* v_cfg.savings_category_pattern), 0)
      into v_inc, v_sav
      from public.finance_transactions
      where owner_id = v_owner and not pending and source = 'monarch_mcp'
        and posted_on >= pg_catalog.date_trunc('month', v_today)::date and posted_on <= v_today;
    if v_inc > 0 and v_sav > 0 then
      v_pct := least(100, greatest(1, pg_catalog.ceil(v_sav * 100 / v_inc)::integer));
      v_res := private.core_habit_apply(v_owner, 'savings', v_today, null, v_pct, 'monarch');
      v_xp := v_xp + (v_res->>'xp_awarded')::integer;
      if (v_res->>'tier_up')::boolean then v_tier_up := v_tier_up || 'savings'; end if;
    end if;
  end if;
  return pg_catalog.jsonb_build_object('xp_awarded', v_xp, 'tier_ups', pg_catalog.to_jsonb(v_tier_up));
end $$;
revoke all on function public.core_habits_evaluate() from public, anon;
grant execute on function public.core_habits_evaluate() to authenticated;

-- Everything the card needs in one read: per habit the tier, this period's progress, recent slots and the tier table.
create function public.core_habits_state() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_owner uuid := auth.uid();
  v_today date;
begin
  if v_owner is null then raise exception 'Sign-in required' using errcode = '28000'; end if;
  if public.finance_caller_is_companion() then raise exception 'Core Habits is owner-only' using errcode = '42501'; end if;
  v_today := public.quest_today();
  return pg_catalog.jsonb_build_object('today', v_today, 'habits', coalesce((
    select pg_catalog.jsonb_agg(h.j order by h.ord) from (
      select row_number() over (order by d.habit_key) as ord, pg_catalog.jsonb_build_object(
        'habit_key', d.habit_key, 'title', d.title, 'cadence', d.cadence,
        'tier', coalesce(s.tier, 1), 'current_run', coalesce(s.current_run, 0), 'best_run', coalesce(s.best_run, 0),
        'habit_xp', coalesce(s.xp_total, 0), 'habit_level', private.core_habit_level(coalesce(s.xp_total, 0)),
        'period', (
          select pg_catalog.jsonb_build_object('start', p.period_start, 'tier', p.tier, 'amount', p.amount, 'goal', p.goal,
            'max_amount', p.max_amount, 'qualified_slots', p.qualified_slots, 'met', p.met, 'xp_awarded', p.xp_awarded)
          from public.core_habit_periods p
          where p.owner_id = v_owner and p.habit_key = d.habit_key
            and p.period_start = private.core_habit_period_start(d.cadence, v_today)),
        'slots', coalesce((
          select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('day', sl.slot_day, 'value', greatest(sl.manual_value, sl.auto_value),
            'qualified', sl.qualified, 'source', sl.auto_source) order by sl.slot_day)
          from public.core_habit_slots sl
          where sl.owner_id = v_owner and sl.habit_key = d.habit_key
            and sl.period_start = private.core_habit_period_start(d.cadence, v_today)), '[]'::jsonb),
        'tiers', (
          select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('tier', t.tier, 'amount', t.amount, 'goal', t.goal,
            'event_xp', t.event_xp, 'bonus_xp', t.bonus_xp, 'unlock_run', t.unlock_run, 'unlock_habit_level', t.unlock_habit_level)
            order by t.tier)
          from private.core_habit_tiers t where t.habit_key = d.habit_key)
      ) as j
      from private.core_habit_defs d
      left join public.core_habit_state s on s.owner_id = v_owner and s.habit_key = d.habit_key
    ) h), '[]'::jsonb));
end $$;
revoke all on function public.core_habits_state() from public, anon;
grant execute on function public.core_habits_state() to authenticated;
