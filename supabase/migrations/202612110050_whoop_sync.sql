-- WHOOP sleep + activity sync. TEST first: njqwwimzrsunheehnnnt.
-- Do not apply to production (ugcvhmrriazbbymjxvch) without Connor's approval.
--
-- Mirrors 202612110030_oura_sleep_sync.sql. Additive: one config table, one token table, two owner-read
-- tables, six RPCs, plus two relaxations of existing checks:
--   * health_sleep_ingest.source also allows 'whoop' (so WHOOP shares the one-row-per-night guard with
--     Oura, Apple Health and the manual button: whichever source arrives first wins, no double pay).
--   * connector_sync_status.connector also allows 'whoop'.
-- connector_sync_overview() is NOT replaced (Oura, Monarch and activity work all touch it). WHOOP's row comes
-- from its own public.whoop_overview() and the app merges the two.
--
-- Sleep XP reuses public.record_lights_out (5 XP + capped streak bonus, once per night).
-- Mode gate reuses private.connector_modes connector 'sleep' (disabled / shadow / active / no row).
-- ACTIVITY (workouts, steps from cycles, day strain) is stored here for display. XP for steps and workouts
-- is NOT paid here: ingest_whoop_activity returns per-game-day summaries and the server forwards them to the
-- shared public.ingest_activity_days('whoop', ...) path when it exists (one award per owner/day/kind, whichever
-- device reports first). Day strain has no award rule yet.
-- WHOOP tokens are AES-256-GCM ciphertext made on the server (bound to the owner id and "whoop:").
-- Reverse with supabase/rollbacks/202612110050_whoop_sync_down.sql.

create table private.whoop_config (
  id boolean primary key default true check (id),
  night_start time not null default '17:00',
  lights_out_deadline time not null default '23:00',
  min_sleep_minutes integer not null default 180 check (min_sleep_minutes between 15 and 900),
  min_sleep_performance integer check (min_sleep_performance is null or min_sleep_performance between 1 and 100),
  -- Workouts shorter than this are ignored when counting workouts.
  min_workout_minutes integer not null default 5 check (min_workout_minutes between 1 and 240),
  updated_at timestamptz not null default pg_catalog.now()
);
insert into private.whoop_config default values;
alter table private.whoop_config enable row level security;
revoke all on private.whoop_config from public, anon, authenticated, service_role;
comment on table private.whoop_config is
  'Tunable WHOOP thresholds. Lights Out: asleep between night_start and lights_out_deadline. Activity XP thresholds live in private.activity_config.';

create table private.whoop_connections (
  owner_id uuid primary key references auth.users(id) on delete cascade,
  access_ciphertext text not null check (access_ciphertext ~ '^v1\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$' and length(access_ciphertext) <= 8000),
  refresh_ciphertext text check (refresh_ciphertext is null or (refresh_ciphertext ~ '^v1\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$' and length(refresh_ciphertext) <= 8000)),
  expires_at timestamptz not null,
  fixture boolean not null default false,
  connected_at timestamptz not null default pg_catalog.now(),
  updated_at timestamptz not null default pg_catalog.now()
);
alter table private.whoop_connections enable row level security;
revoke all on private.whoop_connections from public, anon, authenticated, service_role;
comment on table private.whoop_connections is 'Encrypted WHOOP OAuth tokens. Server-made ciphertext only. Never plaintext.';

create table public.whoop_sleep_days (
  owner_id uuid not null references auth.users(id) on delete cascade,
  game_day date not null,
  bedtime_start timestamptz not null,
  bedtime_end timestamptz not null,
  total_sleep_seconds integer check (total_sleep_seconds is null or total_sleep_seconds between 0 and 86400),
  sleep_performance integer check (sleep_performance is null or sleep_performance between 0 and 100),
  updated_at timestamptz not null default pg_catalog.now(),
  primary key (owner_id, game_day),
  constraint whoop_sleep_days_span check (bedtime_end > bedtime_start and bedtime_end <= bedtime_start + interval '20 hours')
);
alter table public.whoop_sleep_days enable row level security;
alter table public.whoop_sleep_days force row level security;
revoke all on public.whoop_sleep_days from public, anon, authenticated;
grant select on public.whoop_sleep_days to authenticated;
create policy whoop_sleep_days_owner_read on public.whoop_sleep_days
  for select to authenticated using ((select auth.uid()) = owner_id);
comment on table public.whoop_sleep_days is 'One WHOOP overnight sleep summary per game day. Owner only. Naps are never stored.';

create table public.whoop_activity_days (
  owner_id uuid not null references auth.users(id) on delete cascade,
  game_day date not null,
  workout_count integer not null default 0 check (workout_count between 0 and 50),
  workout_minutes integer not null default 0 check (workout_minutes between 0 and 2400),
  day_strain numeric(3,1) check (day_strain is null or day_strain between 0 and 21),
  step_count integer check (step_count is null or step_count between 0 and 200000),
  updated_at timestamptz not null default pg_catalog.now(),
  primary key (owner_id, game_day)
);
alter table public.whoop_activity_days enable row level security;
alter table public.whoop_activity_days force row level security;
revoke all on public.whoop_activity_days from public, anon, authenticated;
grant select on public.whoop_activity_days to authenticated;
create policy whoop_activity_days_owner_read on public.whoop_activity_days
  for select to authenticated using ((select auth.uid()) = owner_id);
comment on table public.whoop_activity_days is
  'WHOOP activity per 5 AM Chicago game day: workouts, day strain, steps. Display only; pays no XP. Owner only.';

alter table public.connector_sync_status drop constraint connector_sync_status_connector_check;
alter table public.connector_sync_status add constraint connector_sync_status_connector_check
  check (connector in ('oura', 'whoop'));

alter table public.health_sleep_ingest drop constraint health_sleep_ingest_source_check;
alter table public.health_sleep_ingest add constraint health_sleep_ingest_source_check
  check (source in ('apple_health', 'oura', 'whoop'));

create function public.whoop_save_connection(
  p_access text, p_refresh text, p_expires_at timestamptz, p_fixture boolean default false
) returns void language plpgsql security definer set search_path = '' as $$
declare v_owner uuid := auth.uid();
begin
  if v_owner is null then raise exception 'Sign-in required' using errcode = '28000'; end if;
  if p_expires_at is null or p_expires_at > pg_catalog.now() + interval '400 days' then
    raise exception 'Invalid WHOOP connection' using errcode = '22023';
  end if;
  insert into private.whoop_connections as c (owner_id, access_ciphertext, refresh_ciphertext, expires_at, fixture)
  values (v_owner, p_access, p_refresh, p_expires_at, coalesce(p_fixture, false))
  on conflict (owner_id) do update set access_ciphertext = excluded.access_ciphertext,
    refresh_ciphertext = coalesce(excluded.refresh_ciphertext, c.refresh_ciphertext),
    expires_at = excluded.expires_at, fixture = excluded.fixture, updated_at = pg_catalog.now();
end $$;

create function public.whoop_connection() returns jsonb
language sql stable security definer set search_path = '' as $$
  select pg_catalog.jsonb_build_object('access', c.access_ciphertext, 'refresh', c.refresh_ciphertext,
    'expires_at', c.expires_at, 'fixture', c.fixture)
  from private.whoop_connections c where c.owner_id = auth.uid()
$$;

create function public.whoop_disconnect() returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Sign-in required' using errcode = '28000'; end if;
  delete from private.whoop_connections where owner_id = auth.uid();
  delete from public.connector_sync_status where owner_id = auth.uid() and connector = 'whoop';
end $$;

create function public.ingest_whoop_sleep(p_nights jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_owner uuid := auth.uid();
  v_cfg private.whoop_config%rowtype;
  v_control private.connector_modes%rowtype;
  v_today date;
  v_n record;
  v_in_night boolean;
  v_credit boolean;
  v_req uuid;
  v_lights jsonb;
  v_xp integer;
  v_credited boolean;
  v_total_xp integer := 0;
  v_stored integer := 0;
  v_new_credit integer := 0;
  v_rows integer;
begin
  if v_owner is null then raise exception 'Sign-in required' using errcode = '28000'; end if;
  if p_nights is null or pg_catalog.jsonb_typeof(p_nights) <> 'array' or pg_catalog.jsonb_array_length(p_nights) > 60 then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'invalid', 'xp_awarded', 0);
  end if;
  select * into v_control from private.connector_modes
    where owner_id = v_owner and connector = 'sleep' for share;
  if v_control.mode = 'disabled' then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'connector_disabled', 'xp_awarded', 0);
  end if;
  select * into v_cfg from private.whoop_config where id;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('whoop-sleep:' || v_owner::text, 0));
  v_today := public.quest_today();

  for v_n in
    with raw as (
      select e->>'id' as id, e->>'type' as kind,
        (e->>'bedtime_start')::timestamptz as s, (e->>'bedtime_end')::timestamptz as en,
        (e->>'total_sleep_duration')::integer as dur, (e->>'score')::integer as score
      from pg_catalog.jsonb_array_elements(p_nights) e
    ), elig as (
      select *, public.apple_health_game_day(s) as gd from raw
      where id is not null and kind = 'long_sleep'
        and s is not null and en > s and en <= s + interval '20 hours'
        and coalesce(dur, 0) >= v_cfg.min_sleep_minutes * 60
    )
    select gd, min(s) as first_start, max(en) as last_end, sum(dur)::integer as total, max(score) as score
    from elig group by gd order by gd
  loop
    if v_n.last_end > v_n.first_start + interval '20 hours' then continue; end if;
    insert into public.whoop_sleep_days as d (owner_id, game_day, bedtime_start, bedtime_end, total_sleep_seconds, sleep_performance)
    values (v_owner, v_n.gd, v_n.first_start, v_n.last_end, least(v_n.total, 86400),
      case when v_n.score between 0 and 100 then v_n.score end)
    on conflict (owner_id, game_day) do update set bedtime_start = excluded.bedtime_start,
      bedtime_end = excluded.bedtime_end, total_sleep_seconds = excluded.total_sleep_seconds,
      sleep_performance = coalesce(excluded.sleep_performance, d.sleep_performance), updated_at = pg_catalog.now();
    v_stored := v_stored + 1;

    v_in_night := v_n.first_start >= ((v_n.gd::timestamp + v_cfg.night_start) at time zone 'America/Chicago')
      and v_n.first_start < (((v_n.gd + 1)::timestamp + time '05:00') at time zone 'America/Chicago');
    if not v_in_night or v_n.gd > v_today or v_n.gd < v_today - 2 then continue; end if;
    -- First source wins: Oura, Apple Health, the manual button or an earlier WHOOP sync already decided this night.
    if exists (select 1 from public.health_sleep_ingest where owner_id = v_owner and game_day = v_n.gd) then continue; end if;

    v_credit := v_n.first_start <= ((v_n.gd::timestamp + v_cfg.lights_out_deadline) at time zone 'America/Chicago')
      and (v_cfg.min_sleep_performance is null or coalesce(v_n.score, 0) >= v_cfg.min_sleep_performance)
      and (v_control.mode is null or (v_control.mode = 'active'
        and v_n.gd >= private.connector_award_day(v_control.activated_at)));
    v_req := pg_catalog.md5('whoop:' || v_owner::text || ':' || v_n.gd::text)::uuid;
    v_xp := 0;
    v_credited := false;
    if v_credit then
      v_lights := public.record_lights_out(v_n.gd, v_req);
      v_xp := coalesce((v_lights->>'xp_awarded')::integer, 0);
      v_credited := coalesce((v_lights->>'already')::boolean, true) is not true;
    end if;
    -- on conflict: another source won the race for this night after the check above; keep its row, pay nothing extra.
    insert into public.health_sleep_ingest (owner_id, request_id, game_day, sleep_start, sleep_end, source, source_name, credited)
    values (v_owner, v_req, v_n.gd, v_n.first_start, v_n.last_end, 'whoop', 'WHOOP', v_credited)
    on conflict do nothing;
    get diagnostics v_rows = row_count;
    if v_rows = 1 then
      v_total_xp := v_total_xp + v_xp;
      if v_credited then v_new_credit := v_new_credit + 1; end if;
    end if;
  end loop;

  return pg_catalog.jsonb_build_object('ok', true, 'stored', v_stored, 'credited', v_new_credit,
    'xp_awarded', v_total_xp, 'mode', coalesce(v_control.mode, 'default'));
exception
  when invalid_text_representation or invalid_datetime_format or datetime_field_overflow
    or numeric_value_out_of_range then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'invalid', 'xp_awarded', 0);
end $$;

-- Activity: workouts (count + minutes), day strain and steps per game day. Never awards XP.
-- Returns the per-day summaries so the server can forward them to the shared activity award path.
create function public.ingest_whoop_activity(p_workouts jsonb, p_cycles jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_owner uuid := auth.uid();
  v_cfg private.whoop_config%rowtype;
  v_control private.connector_modes%rowtype;
  v_today date;
  v_d record;
  v_days jsonb := '[]'::jsonb;
begin
  if v_owner is null then raise exception 'Sign-in required' using errcode = '28000'; end if;
  if p_workouts is null or p_cycles is null
     or pg_catalog.jsonb_typeof(p_workouts) <> 'array' or pg_catalog.jsonb_typeof(p_cycles) <> 'array'
     or pg_catalog.jsonb_array_length(p_workouts) > 100 or pg_catalog.jsonb_array_length(p_cycles) > 30 then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'invalid', 'xp_awarded', 0);
  end if;
  select * into v_control from private.connector_modes
    where owner_id = v_owner and connector = 'sleep' for share;
  if v_control.mode = 'disabled' then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'connector_disabled', 'xp_awarded', 0);
  end if;
  select * into v_cfg from private.whoop_config where id;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('whoop-activity:' || v_owner::text, 0));
  v_today := public.quest_today();

  for v_d in
    with w as (
      select public.apple_health_game_day((e->>'start')::timestamptz) as gd,
        pg_catalog.floor(extract(epoch from ((e->>'end')::timestamptz - (e->>'start')::timestamptz)) / 60)::integer as mins
      from pg_catalog.jsonb_array_elements(p_workouts) e
      where e->>'id' is not null and (e->>'end')::timestamptz > (e->>'start')::timestamptz
    ), wd as (
      select gd, (count(*) filter (where mins >= v_cfg.min_workout_minutes))::integer as n,
        least(coalesce(sum(mins) filter (where mins >= v_cfg.min_workout_minutes), 0), 1440)::integer as mins
      from w group by gd
    ), c as (
      select public.apple_health_game_day((e->>'start')::timestamptz) as gd,
        (e->>'strain')::numeric as strain, (e->>'steps')::integer as steps
      from pg_catalog.jsonb_array_elements(p_cycles) e where e->>'id' is not null
    ), cd as (
      select gd, max(strain) as strain, sum(steps)::integer as steps from c group by gd
    )
    select coalesce(wd.gd, cd.gd) as gd, coalesce(wd.n, 0) as n, coalesce(wd.mins, 0) as mins, cd.strain, cd.steps
    from wd full join cd on cd.gd = wd.gd
    where coalesce(wd.gd, cd.gd) between v_today - 7 and v_today
    order by 1
  loop
    -- Values only move up, so a re-sync can never take anything away.
    insert into public.whoop_activity_days as a (owner_id, game_day, workout_count, workout_minutes, day_strain, step_count)
    values (v_owner, v_d.gd, least(v_d.n, 50), least(v_d.mins, 1440), v_d.strain, v_d.steps)
    on conflict (owner_id, game_day) do update set
      workout_count = greatest(a.workout_count, excluded.workout_count),
      workout_minutes = greatest(a.workout_minutes, excluded.workout_minutes),
      day_strain = case when a.day_strain is null then excluded.day_strain when excluded.day_strain is null then a.day_strain else greatest(a.day_strain, excluded.day_strain) end,
      step_count = case when a.step_count is null then excluded.step_count when excluded.step_count is null then a.step_count else greatest(a.step_count, excluded.step_count) end,
      updated_at = pg_catalog.now();
    v_days := v_days || pg_catalog.jsonb_build_array(pg_catalog.jsonb_build_object(
      'day', v_d.gd, 'steps', v_d.steps, 'workout_count', least(v_d.n, 50), 'workout_minutes', least(v_d.mins, 1440)));
  end loop;

  return pg_catalog.jsonb_build_object('ok', true, 'days', pg_catalog.jsonb_array_length(v_days), 'summaries', v_days, 'xp_awarded', 0);
exception
  when invalid_text_representation or invalid_datetime_format or datetime_field_overflow
    or numeric_value_out_of_range or null_value_not_allowed then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'invalid', 'xp_awarded', 0);
end $$;

-- The WHOOP row of the Connected apps list (same shape as a connector_sync_overview() row) plus the latest activity day.
create function public.whoop_overview() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_owner uuid := auth.uid();
  v_conn boolean;
  v_mode text;
  v_s public.connector_sync_status%rowtype;
  v_a public.whoop_activity_days%rowtype;
begin
  if v_owner is null then raise exception 'Sign-in required' using errcode = '28000'; end if;
  v_conn := exists (select 1 from private.whoop_connections where owner_id = v_owner);
  select mode into v_mode from private.connector_modes where owner_id = v_owner and connector = 'sleep';
  select * into v_s from public.connector_sync_status where owner_id = v_owner and connector = 'whoop';
  select * into v_a from public.whoop_activity_days
    where owner_id = v_owner and game_day <= public.quest_today() order by game_day desc limit 1;
  return pg_catalog.jsonb_build_object(
    'connector', 'whoop', 'label', 'WHOOP', 'connected', v_conn, 'can_sync', v_conn,
    'status', case when not v_conn then 'not_connected' when v_s.last_error is not null then 'error'
      when v_s.last_success_at is not null then 'ok' else 'pending' end,
    'last_synced_at', v_s.last_success_at, 'last_attempt_at', v_s.last_attempt_at, 'error', v_s.last_error,
    'rewards', case coalesce(v_mode, 'default') when 'disabled' then 'off' when 'shadow' then 'shadow' else 'on' end,
    'activity', case when v_conn and v_a.owner_id is not null then pg_catalog.jsonb_build_object(
      'game_day', v_a.game_day, 'workouts', v_a.workout_count, 'workout_minutes', v_a.workout_minutes,
      'day_strain', v_a.day_strain, 'steps', v_a.step_count) end);
end $$;

revoke all on function public.whoop_save_connection(text, text, timestamptz, boolean) from public, anon;
revoke all on function public.whoop_connection() from public, anon;
revoke all on function public.whoop_disconnect() from public, anon;
revoke all on function public.ingest_whoop_sleep(jsonb) from public, anon;
revoke all on function public.ingest_whoop_activity(jsonb, jsonb) from public, anon;
revoke all on function public.whoop_overview() from public, anon;
grant execute on function public.whoop_save_connection(text, text, timestamptz, boolean) to authenticated;
grant execute on function public.whoop_connection() to authenticated;
grant execute on function public.whoop_disconnect() to authenticated;
grant execute on function public.ingest_whoop_sleep(jsonb) to authenticated;
grant execute on function public.ingest_whoop_activity(jsonb, jsonb) to authenticated;
grant execute on function public.whoop_overview() to authenticated;

notify pgrst, 'reload schema';
