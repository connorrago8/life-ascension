-- Activity from connected devices: steps, active minutes, workouts. TEST first: njqwwimzrsunheehnnnt.
-- Do not apply to production (ugcvhmrriazbbymjxvch) without Connor's approval.
--
-- Additive. Source-generic: Oura now, WHOOP and Apple Health plug in by passing their own source name
-- to public.ingest_activity_days. Per-source day rows never overwrite each other, and awards are keyed
-- by (owner, game day, kind) only, so two devices reporting the same day can never pay twice.
--
-- Rewards (tunable in private.activity_config, no deploy needed):
--   steps: the day's best step count (any source, plus the Apple Health wellness reading) reaches step_goal
--   move:  a workout of at least workout_min_minutes was logged, or active_minutes_goal minutes of
--          moderate or vigorous activity were recorded (so the Oura "daily" scope alone can earn it)
-- Each kind pays once per game day, never negative (xp >= 1), never for days older than 2 game days,
-- and uses the 5 AM Chicago game day (public.quest_today). Like Lights Out, these awards are not
-- xp_ledger quest completions: they do not take the flat first-quest XP and do not touch quest streaks.
-- They are added to public.lifetime_xp_total and to the weekly couple recap's own-XP sum.
--
-- Mode gate: reuses private.connector_modes connector 'sleep' (the Health connector).
--   disabled = nothing stored, shadow = stored with 0 XP, active = XP from the next game day,
--   no row = same as the Apple Health and Oura sleep paths.
--
-- Reverse with supabase/rollbacks/202612110050_activity_sync_down.sql.

create table private.activity_config (
  id boolean primary key default true check (id),
  step_goal integer not null default 8000 check (step_goal between 1000 and 100000),
  steps_xp integer not null default 6 check (steps_xp between 1 and 50),
  active_minutes_goal integer not null default 30 check (active_minutes_goal between 5 and 600),
  workout_min_minutes integer not null default 20 check (workout_min_minutes between 5 and 600),
  move_xp integer not null default 8 check (move_xp between 1 and 50),
  updated_at timestamptz not null default pg_catalog.now()
);
insert into private.activity_config default values;
alter table private.activity_config enable row level security;
revoke all on private.activity_config from public, anon, authenticated, service_role;
comment on table private.activity_config is
  'Tunable activity thresholds and XP. Example: update private.activity_config set step_goal = 10000;';

create table public.activity_days (
  owner_id uuid not null references auth.users(id) on delete cascade,
  game_day date not null,
  source text not null check (source in ('oura', 'whoop', 'apple_health')),
  steps integer check (steps is null or steps between 0 and 200000),
  active_calories integer check (active_calories is null or active_calories between 0 and 20000),
  activity_score integer check (activity_score is null or activity_score between 0 and 100),
  active_minutes integer check (active_minutes is null or active_minutes between 0 and 1440),
  workout_count integer check (workout_count is null or workout_count between 0 and 50),
  workout_minutes integer check (workout_minutes is null or workout_minutes between 0 and 1440),
  updated_at timestamptz not null default pg_catalog.now(),
  primary key (owner_id, game_day, source)
);
alter table public.activity_days enable row level security;
alter table public.activity_days force row level security;
revoke all on public.activity_days from public, anon, authenticated;
grant select on public.activity_days to authenticated;
create policy activity_days_owner_read on public.activity_days
  for select to authenticated using ((select auth.uid()) = owner_id);
comment on table public.activity_days is
  'One activity summary per owner, game day and source. Values are numbers only. Null = the source did not report it.';

create table public.activity_awards (
  owner_id uuid not null references auth.users(id) on delete cascade,
  game_day date not null,
  kind text not null check (kind in ('steps', 'move')),
  xp_awarded integer not null check (xp_awarded >= 1),
  source text not null check (source in ('oura', 'whoop', 'apple_health')),
  awarded_at timestamptz not null default pg_catalog.now(),
  primary key (owner_id, game_day, kind)
);
alter table public.activity_awards enable row level security;
alter table public.activity_awards force row level security;
revoke all on public.activity_awards from public, anon, authenticated;
grant select on public.activity_awards to authenticated;
create policy activity_awards_owner_read on public.activity_awards
  for select to authenticated using ((select auth.uid()) = owner_id);
comment on table public.activity_awards is
  'One row per owner, game day and kind. The primary key is what makes activity XP pay once, whichever device reports first.';

create function public.ingest_activity_days(p_source text, p_days jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_owner uuid := auth.uid();
  v_cfg private.activity_config%rowtype;
  v_control private.connector_modes%rowtype;
  v_today date;
  v_row record;
  v_day record;
  v_credit boolean;
  v_stored integer := 0;
  v_credited integer := 0;
  v_xp integer := 0;
  v_steps integer;
  v_wellness integer;
  v_inserted integer;
begin
  if v_owner is null then raise exception 'Sign-in required' using errcode = '28000'; end if;
  if p_source is null or p_source not in ('oura', 'whoop', 'apple_health') then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'invalid', 'xp_awarded', 0);
  end if;
  if p_days is null or pg_catalog.jsonb_typeof(p_days) <> 'array' or pg_catalog.jsonb_array_length(p_days) > 31 then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'invalid', 'xp_awarded', 0);
  end if;
  select * into v_control from private.connector_modes
    where owner_id = v_owner and connector = 'sleep' for share;
  if v_control.mode = 'disabled' then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'connector_disabled', 'xp_awarded', 0);
  end if;
  select * into v_cfg from private.activity_config where id;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('activity:' || v_owner::text, 0));
  v_today := public.quest_today();

  for v_row in
    select (e->>'day')::date as day, (e->>'steps')::integer as steps,
      (e->>'active_calories')::integer as active_calories, (e->>'activity_score')::integer as activity_score,
      (e->>'active_minutes')::integer as active_minutes, (e->>'workout_count')::integer as workout_count,
      (e->>'workout_minutes')::integer as workout_minutes
    from pg_catalog.jsonb_array_elements(p_days) e
  loop
    if v_row.day is null or v_row.day < v_today - 30 or v_row.day > v_today + 1 then continue; end if;
    if coalesce(v_row.steps, 0) not between 0 and 200000
      or coalesce(v_row.active_calories, 0) not between 0 and 20000
      or coalesce(v_row.activity_score, 0) not between 0 and 100
      or coalesce(v_row.active_minutes, 0) not between 0 and 1440
      or coalesce(v_row.workout_count, 0) not between 0 and 50
      or coalesce(v_row.workout_minutes, 0) not between 0 and 1440 then continue; end if;
    insert into public.activity_days as d (owner_id, game_day, source, steps, active_calories, activity_score,
      active_minutes, workout_count, workout_minutes)
    values (v_owner, v_row.day, p_source, v_row.steps, v_row.active_calories, v_row.activity_score,
      v_row.active_minutes, v_row.workout_count, v_row.workout_minutes)
    on conflict (owner_id, game_day, source) do update set
      steps = coalesce(excluded.steps, d.steps),
      active_calories = coalesce(excluded.active_calories, d.active_calories),
      activity_score = coalesce(excluded.activity_score, d.activity_score),
      active_minutes = coalesce(excluded.active_minutes, d.active_minutes),
      workout_count = coalesce(excluded.workout_count, d.workout_count),
      workout_minutes = coalesce(excluded.workout_minutes, d.workout_minutes),
      updated_at = pg_catalog.now();
    v_stored := v_stored + 1;
  end loop;

  -- Evaluate the eligible days from every source together, so a second device can never pay again.
  for v_day in
    select d.game_day,
      max(d.steps) as steps, max(d.active_minutes) as active_minutes,
      max(d.workout_count) as workout_count, max(d.workout_minutes) as workout_minutes
    from public.activity_days d
    where d.owner_id = v_owner and d.game_day between v_today - 2 and v_today
    group by d.game_day order by d.game_day
  loop
    v_credit := v_control.mode is null
      or (v_control.mode = 'active' and v_day.game_day >= private.connector_award_day(v_control.activated_at));
    if not v_credit then continue; end if;
    select w.steps into v_wellness from public.wellness_readings w
      where w.user_id = v_owner and w.reading_date = v_day.game_day;
    v_steps := greatest(coalesce(v_day.steps, 0), coalesce(v_wellness, 0));
    if v_steps >= v_cfg.step_goal then
      insert into public.activity_awards (owner_id, game_day, kind, xp_awarded, source)
      values (v_owner, v_day.game_day, 'steps', v_cfg.steps_xp, p_source)
      on conflict (owner_id, game_day, kind) do nothing;
      get diagnostics v_inserted = row_count;
      if v_inserted > 0 then v_credited := v_credited + 1; v_xp := v_xp + v_cfg.steps_xp; end if;
    end if;
    if (coalesce(v_day.workout_count, 0) >= 1 and coalesce(v_day.workout_minutes, 0) >= v_cfg.workout_min_minutes)
       or coalesce(v_day.active_minutes, 0) >= v_cfg.active_minutes_goal then
      insert into public.activity_awards (owner_id, game_day, kind, xp_awarded, source)
      values (v_owner, v_day.game_day, 'move', v_cfg.move_xp, p_source)
      on conflict (owner_id, game_day, kind) do nothing;
      get diagnostics v_inserted = row_count;
      if v_inserted > 0 then v_credited := v_credited + 1; v_xp := v_xp + v_cfg.move_xp; end if;
    end if;
  end loop;

  return pg_catalog.jsonb_build_object('ok', true, 'stored', v_stored, 'credited', v_credited,
    'xp_awarded', v_xp, 'mode', coalesce(v_control.mode, 'default'));
exception
  when invalid_text_representation or invalid_datetime_format or datetime_field_overflow
    or numeric_value_out_of_range or invalid_parameter_value then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'invalid', 'xp_awarded', 0);
end $$;

create function public.activity_overview() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_owner uuid := auth.uid();
  v_cfg private.activity_config%rowtype;
  v_today date;
  v_d record;
  v_wellness integer;
  v_steps integer;
  v_xp integer;
  v_kinds jsonb;
  v_sources jsonb;
begin
  if v_owner is null then raise exception 'Sign-in required' using errcode = '28000'; end if;
  select * into v_cfg from private.activity_config where id;
  v_today := public.quest_today();
  select max(d.steps) as steps, max(d.active_calories) as active_calories, max(d.activity_score) as activity_score,
    max(d.active_minutes) as active_minutes, max(d.workout_count) as workout_count, max(d.workout_minutes) as workout_minutes,
    max(d.updated_at) as updated_at
    into v_d from public.activity_days d where d.owner_id = v_owner and d.game_day = v_today;
  select w.steps into v_wellness from public.wellness_readings w where w.user_id = v_owner and w.reading_date = v_today;
  v_steps := greatest(coalesce(v_d.steps, 0), coalesce(v_wellness, 0));
  select coalesce(sum(a.xp_awarded), 0), coalesce(pg_catalog.jsonb_agg(a.kind order by a.kind), '[]'::jsonb)
    into v_xp, v_kinds from public.activity_awards a where a.owner_id = v_owner and a.game_day = v_today;
  select coalesce(pg_catalog.jsonb_agg(distinct d.source), '[]'::jsonb) into v_sources
    from public.activity_days d where d.owner_id = v_owner and d.game_day = v_today;
  return pg_catalog.jsonb_build_object(
    'game_day', v_today, 'steps', v_steps, 'step_goal', v_cfg.step_goal,
    'active_calories', v_d.active_calories, 'activity_score', v_d.activity_score,
    'active_minutes', v_d.active_minutes, 'active_minutes_goal', v_cfg.active_minutes_goal,
    'workout_count', v_d.workout_count, 'workout_minutes', v_d.workout_minutes,
    'workout_min_minutes', v_cfg.workout_min_minutes,
    'steps_xp', v_cfg.steps_xp, 'move_xp', v_cfg.move_xp,
    'earned_xp', v_xp, 'earned', v_kinds, 'sources', v_sources, 'updated_at', v_d.updated_at);
end $$;

revoke all on function public.ingest_activity_days(text, jsonb) from public, anon;
revoke all on function public.activity_overview() from public, anon;
grant execute on function public.ingest_activity_days(text, jsonb) to authenticated;
grant execute on function public.activity_overview() to authenticated;

-- Activity XP counts toward lifetime XP and the weekly recap, exactly like Lights Out.

CREATE OR REPLACE FUNCTION public.lifetime_xp_total(p_owner uuid)
 RETURNS bigint
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select (
    coalesce((select sum(amount) from public.xp_ledger where owner_id = p_owner), 0)
    + coalesce((select sum(amount) from public.xp_ledger_adjustments where owner_id = p_owner), 0)
    + coalesce((select sum(xp_awarded) from public.health_lights_out where owner_id = p_owner), 0)
    + coalesce((select sum(xp_awarded) from public.activity_awards where owner_id = p_owner), 0)
    + coalesce((select sum(signed_delta) from public.quest_xp_corrections where owner_id = p_owner), 0)
    + coalesce((select sum(amount) from public.companion_xp_ledger where owner_id = p_owner), 0)
    + coalesce((
      select sum(xp_awarded) from public.companion_activities
      where subject_id = p_owner and voided_at is null and ledger_id is null
    ), 0)
  )::bigint
$function$;

CREATE OR REPLACE FUNCTION public._couple_weekly_recap_at(p_at timestamp with time zone)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  u uuid := auth.uid();
  b public.companion_bonds%rowtype;
  v_schedule text;
  v_tz text := 'America/Chicago';
  v_today date;
  v_week date;
  v_start timestamptz;
  v_end timestamptz;
  v_i integer;
  v_best integer := 0;
  v_len integer;
  v_connor_done integer := 0;
  v_connor_xp integer := 0;
  v_connor_life bigint := 0;
  v_izzy_done integer := 0;
  v_izzy_xp integer := 0;
  v_izzy_life bigint := 0;
  v_izzy_best integer := 0;
  v_couple integer := 0;
  v_moment text;
  v_highlight text;
  v_next text;
begin
  if u is null then raise exception 'Sign-in required'; end if;
  if p_at is null then raise exception 'Invalid recap'; end if;
  select * into b from public.companion_bonds
    where status = 'active' and u in (inviter_id, companion_id)
    order by accepted_at desc nulls last, created_at desc
    limit 1;
  if not found or b.companion_id is null then raise exception 'Companion connection required'; end if;
  select recap_schedule into v_schedule from public.couple_xp_config where singleton;
  if v_schedule is distinct from 'sunday_chicago_5am_previous_7' then
    return pg_catalog.jsonb_build_object(
      'visible', false, 'pending', true, 'schedule', v_schedule,
      'weekStart', null, 'weekEnd', null, 'timeZone', v_tz, 'partners', '[]'::jsonb);
  end if;
  v_today := public.quest_game_day(p_at, v_tz);
  if pg_catalog.date_part('isodow', v_today) <> 7 then
    return pg_catalog.jsonb_build_object(
      'visible', false, 'pending', true, 'schedule', v_schedule,
      'weekStart', null, 'weekEnd', null, 'timeZone', v_tz, 'partners', '[]'::jsonb);
  end if;
  v_week := v_today - 7;
  v_start := ((v_week::timestamp + interval '5 hours') at time zone v_tz);
  v_end := ((v_today::timestamp + interval '5 hours') at time zone v_tz);
  for v_i in 0..6 loop
    v_len := public._quest_streak_fire_at(b.inviter_id, v_week + v_i + 1, v_tz);
    if v_len > v_best then v_best := v_len; end if;
    v_len := public._companion_streak_at(b.companion_id, b.id, v_week + v_i + 1, v_tz);
    if v_len > v_izzy_best then v_izzy_best := v_len; end if;
  end loop;
  select count(*) filter (where net > 0), coalesce(sum(net) filter (where net > 0), 0)
    into v_connor_done, v_connor_xp
  from (
    select l.amount + coalesce((select sum(a.amount) from public.xp_ledger_adjustments a where a.ledger_id = l.id), 0) as net
    from public.xp_ledger l
    where l.owner_id = b.inviter_id and l.awarded_at >= v_start and l.awarded_at < v_end
  ) rows;
  v_connor_xp := v_connor_xp
    + coalesce((select sum(h.xp_awarded) from public.health_lights_out h where h.owner_id = b.inviter_id and h.game_day >= v_week and h.game_day < v_today), 0)
    + coalesce((select sum(aa.xp_awarded) from public.activity_awards aa where aa.owner_id = b.inviter_id and aa.game_day >= v_week and aa.game_day < v_today), 0)
    + coalesce((select sum(c.signed_delta) from public.quest_xp_corrections c where c.owner_id = b.inviter_id and c.created_at >= v_start and c.created_at < v_end), 0)
    + coalesce((select sum(l.amount) from public.companion_xp_ledger l where l.owner_id = b.inviter_id and l.created_at >= v_start and l.created_at < v_end), 0)
    + coalesce((select sum(a.xp_awarded) from public.companion_activities a where a.subject_id = b.inviter_id and a.voided_at is null and a.ledger_id is null and a.created_at >= v_start and a.created_at < v_end), 0);
  v_connor_life := public.lifetime_xp_total(b.inviter_id);
  select count(*) into v_izzy_done from (
    select a.id from public.companion_activities a
      where a.bond_id = b.id and a.subject_id = b.companion_id and a.voided_at is null
        and a.created_at >= v_start and a.created_at < v_end
    union all
    select aw.id from public.couple_quest_awards aw
      where aw.bond_id = b.id and aw.created_at >= v_start and aw.created_at < v_end
  ) done_rows;
  select coalesce(sum(amount), 0)
    into v_izzy_xp
  from public.companion_xp_ledger l
  where l.owner_id = b.companion_id and l.bond_id = b.id and l.created_at >= v_start and l.created_at < v_end;
  v_izzy_xp := v_izzy_xp
    + coalesce((select sum(l.amount + coalesce((select sum(a.amount) from public.xp_ledger_adjustments a where a.ledger_id = l.id), 0))
        from public.xp_ledger l where l.owner_id = b.companion_id and l.awarded_at >= v_start and l.awarded_at < v_end), 0)
    + coalesce((select sum(a.xp_awarded) from public.companion_activities a where a.subject_id = b.companion_id and a.voided_at is null and a.ledger_id is null and a.created_at >= v_start and a.created_at < v_end), 0)
    + coalesce((select sum(h.xp_awarded) from public.health_lights_out h where h.owner_id = b.companion_id and h.game_day >= v_week and h.game_day < v_today), 0)
    + coalesce((select sum(aa.xp_awarded) from public.activity_awards aa where aa.owner_id = b.companion_id and aa.game_day >= v_week and aa.game_day < v_today), 0)
    + coalesce((select sum(c.signed_delta) from public.quest_xp_corrections c where c.owner_id = b.companion_id and c.created_at >= v_start and c.created_at < v_end), 0);
  v_izzy_life := public.lifetime_xp_total(b.companion_id);
  select count(*) into v_couple from public.couple_quest_awards aw
    where aw.bond_id = b.id and aw.created_at >= v_start and aw.created_at < v_end;
  select s.title into v_moment from (
    select a.title, a.created_at from public.companion_activities a
      where a.bond_id = b.id and a.voided_at is null and a.created_at >= v_start and a.created_at < v_end
    union all
    select q.title, aw.created_at from public.couple_quest_awards aw
      join public.couple_quests q on q.id = aw.quest_id
      where aw.bond_id = b.id and aw.created_at >= v_start and aw.created_at < v_end
  ) s order by s.created_at desc limit 1;
  select q.title into v_highlight from public.couple_quest_awards aw
    join public.couple_quests q on q.id = aw.quest_id
    where aw.bond_id = b.id and aw.created_at >= v_start and aw.created_at < v_end
    order by aw.created_at desc limit 1;
  select q.title into v_next from public.couple_quests q
    where q.bond_id = b.id
      and not exists (
        select 1 from public.couple_quest_awards aw
        where aw.quest_id = q.id and aw.created_at >= v_start and aw.created_at < v_end
      )
    order by q.created_at limit 1;
  return pg_catalog.jsonb_build_object(
    'visible', true,
    'pending', true,
    'schedule', v_schedule,
    'weekStart', v_week,
    'weekEnd', v_today,
    'timeZone', v_tz,
    'coupleQuestsCompleted', v_couple,
    'bestMomentTitle', v_moment,
    'coupleQuestTitle', v_highlight,
    'unlockNames', '[]'::jsonb,
    'nextQuestTitle', v_next,
    'partners', case
      when u = b.companion_id then pg_catalog.jsonb_build_array(
        pg_catalog.jsonb_build_object(
          'role', 'companion', 'userId', b.companion_id, 'done', v_izzy_done, 'xp', v_izzy_xp,
          'level', public.profile_level(v_izzy_life),
          'levelsGained', public.profile_level(v_izzy_life) - public.profile_level(v_izzy_life - v_izzy_xp),
          'longestStreak', v_izzy_best))
      else pg_catalog.jsonb_build_array(
        pg_catalog.jsonb_build_object(
          'role', 'adventurer', 'userId', b.inviter_id, 'done', v_connor_done, 'xp', v_connor_xp,
          'level', public.profile_level(v_connor_life),
          'levelsGained', public.profile_level(v_connor_life) - public.profile_level(v_connor_life - v_connor_xp),
          'longestStreak', v_best),
        pg_catalog.jsonb_build_object(
          'role', 'companion', 'userId', b.companion_id, 'done', v_izzy_done, 'xp', v_izzy_xp,
          'level', public.profile_level(v_izzy_life),
          'levelsGained', public.profile_level(v_izzy_life) - public.profile_level(v_izzy_life - v_izzy_xp),
          'longestStreak', v_izzy_best))
    end);
end $function$;

notify pgrst, 'reload schema';
