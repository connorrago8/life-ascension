-- Oura sleep sync and connector sync status. TEST first: njqwwimzrsunheehnnnt.
-- Do not apply to production (ugcvhmrriazbbymjxvch) without Connor's approval.
--
-- Additive: new private config + token tables, two owner-read tables, six RPCs.
-- One relaxing change: health_sleep_ingest.source also allows 'oura', so Oura and the
-- Apple Health Shortcut share the one-row-per-night guard (whichever arrives first wins).
--
-- Sleep XP reuses public.record_lights_out (5 XP + capped streak bonus, once per night).
-- Mode gate reuses private.connector_modes connector 'sleep':
--   disabled = nothing stored, shadow = stored with 0 XP, active = XP from the next game day,
--   no row = same as the Apple Health path.
-- Oura tokens are AES-256-GCM ciphertext made on the server (key in OURA_TOKEN_ENCRYPTION_KEY,
-- bound to the owner id). Plaintext tokens never reach the database or the browser.
-- Thresholds live in private.oura_sleep_config (one row) so they can be tuned without a deploy.
-- Reverse with supabase/rollbacks/202612110030_oura_sleep_sync_down.sql.

create schema if not exists private;

create table private.oura_sleep_config (
  id boolean primary key default true check (id),
  night_start time not null default '17:00',
  lights_out_deadline time not null default '23:00',
  min_sleep_minutes integer not null default 180 check (min_sleep_minutes between 15 and 900),
  credit_types text[] not null default array['long_sleep']::text[]
    check (credit_types <@ array['long_sleep','sleep','late_nap']::text[] and cardinality(credit_types) > 0),
  min_sleep_score integer check (min_sleep_score is null or min_sleep_score between 1 and 100),
  updated_at timestamptz not null default pg_catalog.now()
);
insert into private.oura_sleep_config default values;
alter table private.oura_sleep_config enable row level security;
revoke all on private.oura_sleep_config from public, anon, authenticated, service_role;
comment on table private.oura_sleep_config is
  'Tunable Oura sleep thresholds. night_start..lights_out_deadline earns Lights Out. Game day ends 5 AM Chicago.';

create table private.oura_connections (
  owner_id uuid primary key references auth.users(id) on delete cascade,
  access_ciphertext text not null check (access_ciphertext ~ '^v1\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$' and length(access_ciphertext) <= 8000),
  refresh_ciphertext text check (refresh_ciphertext is null or (refresh_ciphertext ~ '^v1\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$' and length(refresh_ciphertext) <= 8000)),
  expires_at timestamptz not null,
  fixture boolean not null default false,
  connected_at timestamptz not null default pg_catalog.now(),
  updated_at timestamptz not null default pg_catalog.now()
);
alter table private.oura_connections enable row level security;
revoke all on private.oura_connections from public, anon, authenticated, service_role;
comment on table private.oura_connections is
  'Encrypted Oura OAuth tokens. Server-made ciphertext only. Never plaintext.';

create table public.oura_sleep_days (
  owner_id uuid not null references auth.users(id) on delete cascade,
  game_day date not null,
  bedtime_start timestamptz not null,
  bedtime_end timestamptz not null,
  total_sleep_seconds integer check (total_sleep_seconds is null or total_sleep_seconds between 0 and 86400),
  sleep_score integer check (sleep_score is null or sleep_score between 0 and 100),
  updated_at timestamptz not null default pg_catalog.now(),
  primary key (owner_id, game_day),
  constraint oura_sleep_days_span check (bedtime_end > bedtime_start and bedtime_end <= bedtime_start + interval '20 hours')
);
alter table public.oura_sleep_days enable row level security;
alter table public.oura_sleep_days force row level security;
revoke all on public.oura_sleep_days from public, anon, authenticated;
grant select on public.oura_sleep_days to authenticated;
create policy oura_sleep_days_owner_read on public.oura_sleep_days
  for select to authenticated using ((select auth.uid()) = owner_id);
comment on table public.oura_sleep_days is
  'One Oura sleep summary per game day: bedtime, total sleep, score. Owner only.';

create table public.connector_sync_status (
  owner_id uuid not null references auth.users(id) on delete cascade,
  connector text not null check (connector in ('oura')),
  last_attempt_at timestamptz not null,
  last_success_at timestamptz,
  last_error text check (last_error is null or last_error in (
    'not_configured','sign_in_required','source_failed','rate_limited','import_failed','connector_disabled')),
  nights integer not null default 0 check (nights between 0 and 100),
  primary key (owner_id, connector)
);
alter table public.connector_sync_status enable row level security;
alter table public.connector_sync_status force row level security;
revoke all on public.connector_sync_status from public, anon, authenticated;
grant select on public.connector_sync_status to authenticated;
create policy connector_sync_status_owner_read on public.connector_sync_status
  for select to authenticated using ((select auth.uid()) = owner_id);

alter table public.health_sleep_ingest drop constraint health_sleep_ingest_source_check;
alter table public.health_sleep_ingest add constraint health_sleep_ingest_source_check
  check (source in ('apple_health', 'oura'));

create function public.oura_save_connection(
  p_access text, p_refresh text, p_expires_at timestamptz, p_fixture boolean default false
) returns void language plpgsql security definer set search_path = '' as $$
declare v_owner uuid := auth.uid();
begin
  if v_owner is null then raise exception 'Sign-in required' using errcode = '28000'; end if;
  if p_expires_at is null or p_expires_at > pg_catalog.now() + interval '400 days' then
    raise exception 'Invalid Oura connection' using errcode = '22023';
  end if;
  insert into private.oura_connections as c (owner_id, access_ciphertext, refresh_ciphertext, expires_at, fixture)
  values (v_owner, p_access, p_refresh, p_expires_at, coalesce(p_fixture, false))
  on conflict (owner_id) do update set access_ciphertext = excluded.access_ciphertext,
    refresh_ciphertext = coalesce(excluded.refresh_ciphertext, c.refresh_ciphertext),
    expires_at = excluded.expires_at, fixture = excluded.fixture, updated_at = pg_catalog.now();
end $$;

create function public.oura_connection() returns jsonb
language sql stable security definer set search_path = '' as $$
  select pg_catalog.jsonb_build_object('access', c.access_ciphertext, 'refresh', c.refresh_ciphertext,
    'expires_at', c.expires_at, 'fixture', c.fixture)
  from private.oura_connections c where c.owner_id = auth.uid()
$$;

create function public.oura_disconnect() returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Sign-in required' using errcode = '28000'; end if;
  delete from private.oura_connections where owner_id = auth.uid();
  delete from public.connector_sync_status where owner_id = auth.uid() and connector = 'oura';
end $$;

create function public.record_connector_sync(p_connector text, p_error text, p_nights integer)
returns void language plpgsql security definer set search_path = '' as $$
declare v_owner uuid := auth.uid();
begin
  if v_owner is null then raise exception 'Sign-in required' using errcode = '28000'; end if;
  insert into public.connector_sync_status as s (owner_id, connector, last_attempt_at, last_success_at, last_error, nights)
  values (v_owner, p_connector, pg_catalog.now(), case when p_error is null then pg_catalog.now() end, p_error,
    case when p_error is null then least(greatest(coalesce(p_nights, 0), 0), 100) else 0 end)
  on conflict (owner_id, connector) do update set last_attempt_at = excluded.last_attempt_at,
    last_success_at = coalesce(excluded.last_success_at, s.last_success_at),
    last_error = excluded.last_error,
    nights = case when excluded.last_error is null then excluded.nights else s.nights end;
end $$;

create function public.ingest_oura_sleep(p_nights jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_owner uuid := auth.uid();
  v_cfg private.oura_sleep_config%rowtype;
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
  select * into v_cfg from private.oura_sleep_config where id;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('oura-sleep:' || v_owner::text, 0));
  v_today := public.quest_today();

  for v_n in
    with raw as (
      select e->>'id' as id, e->>'type' as kind,
        (e->>'bedtime_start')::timestamptz as s, (e->>'bedtime_end')::timestamptz as en,
        (e->>'total_sleep_duration')::integer as dur, (e->>'score')::integer as score
      from pg_catalog.jsonb_array_elements(p_nights) e
    ), elig as (
      select *, public.apple_health_game_day(s) as gd from raw
      where id is not null and kind = any (v_cfg.credit_types)
        and s is not null and en > s and en <= s + interval '20 hours'
        and coalesce(dur, 0) >= v_cfg.min_sleep_minutes * 60
    )
    select gd, min(s) as first_start, max(en) as last_end, sum(dur)::integer as total, max(score) as score
    from elig group by gd order by gd
  loop
    if v_n.last_end > v_n.first_start + interval '20 hours' then continue; end if;
    insert into public.oura_sleep_days as d (owner_id, game_day, bedtime_start, bedtime_end, total_sleep_seconds, sleep_score)
    values (v_owner, v_n.gd, v_n.first_start, v_n.last_end, least(v_n.total, 86400),
      case when v_n.score between 0 and 100 then v_n.score end)
    on conflict (owner_id, game_day) do update set bedtime_start = excluded.bedtime_start,
      bedtime_end = excluded.bedtime_end, total_sleep_seconds = excluded.total_sleep_seconds,
      sleep_score = coalesce(excluded.sleep_score, d.sleep_score), updated_at = pg_catalog.now();
    v_stored := v_stored + 1;

    v_in_night := v_n.first_start >= ((v_n.gd::timestamp + v_cfg.night_start) at time zone 'America/Chicago')
      and v_n.first_start < (((v_n.gd + 1)::timestamp + time '05:00') at time zone 'America/Chicago');
    if not v_in_night or v_n.gd > v_today or v_n.gd < v_today - 2 then continue; end if;
    if exists (select 1 from public.health_sleep_ingest where owner_id = v_owner and game_day = v_n.gd) then continue; end if;

    v_credit := v_n.first_start <= ((v_n.gd::timestamp + v_cfg.lights_out_deadline) at time zone 'America/Chicago')
      and (v_cfg.min_sleep_score is null or coalesce(v_n.score, 0) >= v_cfg.min_sleep_score)
      and (v_control.mode is null or (v_control.mode = 'active'
        and v_n.gd >= private.connector_award_day(v_control.activated_at)));
    v_req := pg_catalog.md5('oura:' || v_owner::text || ':' || v_n.gd::text)::uuid;
    v_xp := 0;
    v_credited := false;
    if v_credit then
      v_lights := public.record_lights_out(v_n.gd, v_req);
      v_xp := coalesce((v_lights->>'xp_awarded')::integer, 0);
      v_credited := coalesce((v_lights->>'already')::boolean, true) is not true;
    end if;
    insert into public.health_sleep_ingest (owner_id, request_id, game_day, sleep_start, sleep_end, source, source_name, credited)
    values (v_owner, v_req, v_n.gd, v_n.first_start, v_n.last_end, 'oura', 'Oura', v_credited);
    v_total_xp := v_total_xp + v_xp;
    if v_credited then v_new_credit := v_new_credit + 1; end if;
  end loop;

  return pg_catalog.jsonb_build_object('ok', true, 'stored', v_stored, 'credited', v_new_credit,
    'xp_awarded', v_total_xp, 'mode', coalesce(v_control.mode, 'default'));
exception
  when invalid_text_representation or invalid_datetime_format or datetime_field_overflow
    or numeric_value_out_of_range then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'invalid', 'xp_awarded', 0);
end $$;

create function public.connector_sync_overview() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_owner uuid := auth.uid();
  v_out jsonb := '[]'::jsonb;
  v_conn boolean;
  v_mode text;
  v_s public.connector_sync_status%rowtype;
  v_tok timestamptz;
  v_has_tok boolean;
  v_m public.finance_monarch_sync_status%rowtype;
begin
  if v_owner is null then raise exception 'Sign-in required' using errcode = '28000'; end if;
  v_conn := exists (select 1 from private.oura_connections where owner_id = v_owner);
  select mode into v_mode from private.connector_modes where owner_id = v_owner and connector = 'sleep';
  select * into v_s from public.connector_sync_status where owner_id = v_owner and connector = 'oura';
  v_out := v_out || pg_catalog.jsonb_build_array(pg_catalog.jsonb_build_object(
    'connector', 'oura', 'label', 'Oura', 'connected', v_conn, 'can_sync', v_conn,
    'status', case when not v_conn then 'not_connected' when v_s.last_error is not null then 'error'
      when v_s.last_success_at is not null then 'ok' else 'pending' end,
    'last_synced_at', v_s.last_success_at, 'last_attempt_at', v_s.last_attempt_at, 'error', v_s.last_error,
    'rewards', case coalesce(v_mode, 'default') when 'disabled' then 'off' when 'shadow' then 'shadow' else 'on' end));

  select max(last_used_at), bool_or(true) into v_tok, v_has_tok
    from public.health_ingest_tokens where owner_id = v_owner and revoked_at is null;
  v_out := v_out || pg_catalog.jsonb_build_array(pg_catalog.jsonb_build_object(
    'connector', 'apple_health', 'label', 'Apple Health', 'connected', coalesce(v_has_tok, false), 'can_sync', false,
    'status', case when not coalesce(v_has_tok, false) then 'not_connected' when v_tok is null then 'pending' else 'ok' end,
    'last_synced_at', v_tok, 'last_attempt_at', v_tok, 'error', null,
    'rewards', case coalesce(v_mode, 'default') when 'disabled' then 'off' when 'shadow' then 'shadow' else 'on' end));

  if not public.finance_caller_is_companion() then
    v_has_tok := exists (select 1 from public.finance_ingest_tokens where owner_id = v_owner and revoked_at is null);
    select * into v_m from public.finance_monarch_sync_status where owner_id = v_owner;
    v_out := v_out || pg_catalog.jsonb_build_array(pg_catalog.jsonb_build_object(
      'connector', 'monarch', 'label', 'Monarch', 'connected', v_has_tok or v_m.owner_id is not null, 'can_sync', false,
      'status', case when not (v_has_tok or v_m.owner_id is not null) then 'not_connected'
        when v_m.last_error is not null then 'error' when v_m.last_success_at is not null then 'ok' else 'pending' end,
      'last_synced_at', v_m.last_success_at, 'last_attempt_at', v_m.last_attempt_at, 'error', v_m.last_error,
      'rewards', null));
  end if;
  return v_out;
end $$;

revoke all on function public.oura_save_connection(text, text, timestamptz, boolean) from public, anon;
revoke all on function public.oura_connection() from public, anon;
revoke all on function public.oura_disconnect() from public, anon;
revoke all on function public.record_connector_sync(text, text, integer) from public, anon;
revoke all on function public.ingest_oura_sleep(jsonb) from public, anon;
revoke all on function public.connector_sync_overview() from public, anon;
grant execute on function public.oura_save_connection(text, text, timestamptz, boolean) to authenticated;
grant execute on function public.oura_connection() to authenticated;
grant execute on function public.oura_disconnect() to authenticated;
grant execute on function public.record_connector_sync(text, text, integer) to authenticated;
grant execute on function public.ingest_oura_sleep(jsonb) to authenticated;
grant execute on function public.connector_sync_overview() to authenticated;

notify pgrst, 'reload schema';
