-- WHOOP sleep + activity sync smoke. Synthetic users and data only. Run inside a transaction and roll back.
do $$
declare
  a constant uuid := '00000000-0000-4000-8000-00000000e901';
  b constant uuid := '00000000-0000-4000-8000-00000000e902';
  c constant uuid := '00000000-0000-4000-8000-00000000e903';
  t date := public.quest_today();
  r jsonb;
  n integer;
  lo_before integer;
  nights jsonb;
  late jsonb;
  short jsonb;
  work jsonb;
  cyc jsonb;
  ov jsonb;
  w jsonb;
  v_before bigint;
begin
  insert into auth.users (id) values (a), (b), (c);
  nights := jsonb_build_array(jsonb_build_object('id', 'syn-w1', 'type', 'long_sleep',
    'bedtime_start', ((t - 1) + time '22:30') at time zone 'America/Chicago',
    'bedtime_end', (t + time '06:45') at time zone 'America/Chicago',
    'total_sleep_duration', 27000, 'score', 82));
  late := jsonb_build_array(jsonb_build_object('id', 'syn-w2', 'type', 'long_sleep',
    'bedtime_start', ((t - 2) + time '23:40') at time zone 'America/Chicago',
    'bedtime_end', ((t - 1) + time '07:00') at time zone 'America/Chicago',
    'total_sleep_duration', 25000, 'score', 70));
  short := jsonb_build_array(jsonb_build_object('id', 'syn-w3', 'type', 'long_sleep',
    'bedtime_start', ((t - 1) + time '14:00') at time zone 'America/Chicago',
    'bedtime_end', ((t - 1) + time '14:40') at time zone 'America/Chicago',
    'total_sleep_duration', 2400));

  perform set_config('request.jwt.claim.sub', a::text, true);
  perform set_config('request.jwt.claim.role', 'authenticated', true);

  -- No mode row: asleep 10:30 PM earns Lights Out once; the 11:40 PM night is stored but uncredited; the 40 minute rest is ignored.
  r := public.ingest_whoop_sleep(nights || late || short);
  if (r->>'xp_awarded')::int < 5 or r->>'credited' <> '1' or r->>'stored' <> '2' then raise exception 'first sync: %', r; end if;
  r := public.ingest_whoop_sleep(nights || late || short);
  if r->>'xp_awarded' <> '0' or r->>'credited' <> '0' then raise exception 're-sync awarded again: %', r; end if;
  select count(*) into n from public.health_lights_out where owner_id = a;
  if n <> 1 then raise exception 'lights out rows %', n; end if;
  if not exists (select 1 from public.health_sleep_ingest where owner_id = a and game_day = t - 2 and source = 'whoop' and credited = false) then
    raise exception 'late night not recorded as uncredited';
  end if;
  if exists (select 1 from public.health_lights_out where owner_id = a and xp_awarded < 0) then raise exception 'negative xp'; end if;

  -- First source wins: WHOOP already holds last night, so Oura for the same night pays nothing and writes no second ingest row.
  r := public.ingest_oura_sleep(jsonb_build_array(jsonb_build_object('id', 'oura-same', 'type', 'long_sleep',
    'bedtime_start', ((t - 1) + time '22:10') at time zone 'America/Chicago',
    'bedtime_end', (t + time '06:40') at time zone 'America/Chicago', 'total_sleep_duration', 28000)));
  if r->>'xp_awarded' <> '0' or r->>'credited' <> '0' then raise exception 'oura paid a whoop night: %', r; end if;
  select count(*) into n from public.health_sleep_ingest where owner_id = a and game_day = t - 1;
  if n <> 1 then raise exception 'two ingest rows for one night: %', n; end if;

  -- ... and the other way round: user c has an Oura night first, so WHOOP pays nothing for it.
  perform set_config('request.jwt.claim.sub', c::text, true);
  r := public.ingest_oura_sleep(jsonb_build_array(jsonb_build_object('id', 'oura-first', 'type', 'long_sleep',
    'bedtime_start', ((t - 1) + time '22:10') at time zone 'America/Chicago',
    'bedtime_end', (t + time '06:40') at time zone 'America/Chicago', 'total_sleep_duration', 28000)));
  if (r->>'xp_awarded')::int < 5 then raise exception 'oura first: %', r; end if;
  r := public.ingest_whoop_sleep(nights);
  if r->>'xp_awarded' <> '0' or r->>'credited' <> '0' or r->>'stored' <> '1' then raise exception 'whoop paid after oura: %', r; end if;
  select count(*) into n from public.health_lights_out where owner_id = c;
  if n <> 1 then raise exception 'c lights out rows %', n; end if;
  if not exists (select 1 from public.health_sleep_ingest where owner_id = c and game_day = t - 1 and source = 'oura') then
    raise exception 'oura row replaced';
  end if;
  perform set_config('request.jwt.claim.sub', a::text, true);

  -- Bad input is rejected without writing.
  r := public.ingest_whoop_sleep(jsonb_build_array(jsonb_build_object('id','x','type','long_sleep','bedtime_start','nope')));
  if r->>'error' <> 'invalid' then raise exception 'invalid sleep input: %', r; end if;
  r := public.ingest_whoop_activity('{}'::jsonb, '[]'::jsonb);
  if r->>'error' <> 'invalid' then raise exception 'invalid activity input: %', r; end if;
  r := public.ingest_whoop_activity('[{"id":"x","start":"nope","end":"nope"}]'::jsonb, '[]'::jsonb);
  if r->>'error' <> 'invalid' then raise exception 'invalid activity dates: %', r; end if;

  -- Activity: one 45 minute workout, strain 12.4 and 9,100 steps meet the target; nothing pays XP.
  select count(*) into lo_before from public.health_lights_out where owner_id = a;
  work := jsonb_build_array(
    jsonb_build_object('id', 'w1', 'start', ((t) + time '07:30') at time zone 'America/Chicago', 'end', ((t) + time '08:15') at time zone 'America/Chicago', 'strain', 9.4),
    jsonb_build_object('id', 'w2', 'start', ((t) + time '12:00') at time zone 'America/Chicago', 'end', ((t) + time '12:04') at time zone 'America/Chicago', 'strain', 1.0));
  cyc := jsonb_build_array(jsonb_build_object('id', 'c1', 'start', ((t) + time '06:35') at time zone 'America/Chicago', 'strain', 12.4, 'steps', 9100),
    jsonb_build_object('id', 'c0', 'start', ((t - 1) + time '06:40') at time zone 'America/Chicago', 'strain', 6.1, 'steps', null));
  r := public.ingest_whoop_activity(work, cyc);
  if r->>'ok' <> 'true' or r->>'days' <> '2' or r->>'xp_awarded' <> '0' or jsonb_array_length(r->'summaries') <> 2 then raise exception 'activity: %', r; end if;
  select to_jsonb(d) into w from public.whoop_activity_days d where owner_id = a and game_day = t;
  if (w->>'workout_count')::int <> 1 or (w->>'workout_minutes')::int <> 45 or (w->>'step_count')::int <> 9100
     or (w->>'day_strain')::numeric <> 12.4 then raise exception 'today row: %', w; end if;
  select to_jsonb(d) into w from public.whoop_activity_days d where owner_id = a and game_day = t - 1;
  if (w->>'step_count') is not null or (w->>'day_strain')::numeric <> 6.1 then raise exception 'yesterday row: %', w; end if;
  -- The short 4 minute workout is ignored; a re-sync with lower numbers never lowers a day.
  r := public.ingest_whoop_activity('[]'::jsonb, jsonb_build_array(jsonb_build_object('id', 'c1', 'start', ((t) + time '06:35') at time zone 'America/Chicago', 'strain', 3.0, 'steps', 100)));
  select to_jsonb(d) into w from public.whoop_activity_days d where owner_id = a and game_day = t;
  if (w->>'step_count')::int <> 9100 or (w->>'day_strain')::numeric <> 12.4 or (w->>'workout_count')::int <> 1 then
    raise exception 'activity went down: %', w;
  end if;
  select count(*) into n from public.health_lights_out where owner_id = a;
  if n <> lo_before then raise exception 'activity changed XP rows'; end if;

  -- Tunable: with min_workout_minutes = 60 the 45 minute workout no longer counts.
  update private.whoop_config set min_workout_minutes = 60;
  perform set_config('request.jwt.claim.sub', b::text, true);
  r := public.ingest_whoop_activity(work, '[]'::jsonb);
  if (r->'summaries'->0->>'workout_count')::int <> 0 then raise exception 'min_workout_minutes not tunable: %', r; end if;
  update private.whoop_config set min_workout_minutes = 5;
  perform set_config('request.jwt.claim.sub', a::text, true);

  -- Shared award path (only where it is installed): Oura and WHOOP both report the same day, it pays once per kind.
  if to_regprocedure('public.ingest_activity_days(text,jsonb)') is not null then
    r := public.ingest_whoop_activity(work, cyc);
    execute 'select public.ingest_activity_days($1, $2)' into w using 'oura', jsonb_build_array(jsonb_build_object('day', t, 'steps', 9500, 'workout_count', 1, 'workout_minutes', 45));
    if (w->>'xp_awarded')::int < 1 then raise exception 'shared path paid nothing: %', w; end if;
    execute 'select sum(xp_awarded) from public.activity_awards where owner_id = $1' into v_before using a;
    execute 'select public.ingest_activity_days($1, $2)' into w using 'whoop', r->'summaries';
    if w->>'xp_awarded' <> '0' then raise exception 'whoop paid a day oura already paid: %', w; end if;
    execute 'select count(*) from public.activity_awards where owner_id = $1 and game_day = $2' into n using a, t;
    if n <> 2 then raise exception 'awards for the day: %', n; end if;
  end if;

  -- Status and overview.
  perform set_config('request.jwt.claim.sub', a::text, true);
  perform public.record_connector_sync('whoop', null, 2);
  ov := public.whoop_overview();
  if ov->>'connector' <> 'whoop' or ov->>'status' <> 'not_connected' then raise exception 'overview: %', ov; end if;
  perform public.whoop_save_connection('v1.aaaa.bbbb.cccc', null, now() + interval '1 day', true);
  ov := public.whoop_overview();
  if ov->>'status' <> 'ok' or ov->>'last_synced_at' is null or (ov->'activity'->>'steps')::int <> 9100
     or (ov->'activity'->>'workouts')::int <> 1 then raise exception 'overview ok: %', ov; end if;
  perform public.record_connector_sync('whoop', 'rate_limited', 0);
  ov := public.whoop_overview();
  if ov->>'status' <> 'error' or ov->>'error' <> 'rate_limited' or ov->>'last_synced_at' is null then raise exception 'overview error: %', ov; end if;

  -- Partner isolation: b sees none of a's rows and no connection.
  perform set_config('request.jwt.claim.sub', b::text, true);
  execute 'set local role authenticated';
  select count(*) into n from public.whoop_sleep_days;
  if n <> 0 then raise exception 'b saw a sleep days'; end if;
  select count(*) into n from public.whoop_activity_days where game_day = t and workout_count > 0;
  if n <> 0 then raise exception 'b saw a activity'; end if;
  select count(*) into n from public.connector_sync_status;
  if n <> 0 then raise exception 'b saw a sync status'; end if;
  if public.whoop_connection() is not null then raise exception 'b read a connection'; end if;
  if public.whoop_overview()->>'connected' <> 'false' then raise exception 'b overview shows a connection'; end if;
  execute 'reset role';

  -- Disconnect removes tokens and the status row, keeps history.
  perform set_config('request.jwt.claim.sub', a::text, true);
  perform public.whoop_disconnect();
  if exists (select 1 from private.whoop_connections where owner_id = a) then raise exception 'tokens kept'; end if;
  if not exists (select 1 from public.whoop_sleep_days where owner_id = a) then raise exception 'history lost'; end if;

  -- Disabled: nothing stored. Shadow: sleep stored, 0 XP.
  perform set_config('request.jwt.claim.sub', b::text, true);
  insert into private.connector_modes (owner_id, connector) values (b, 'sleep');
  r := public.ingest_whoop_sleep(nights);
  if r->>'error' <> 'connector_disabled' then raise exception 'disabled: %', r; end if;
  r := public.ingest_whoop_activity(work, cyc);
  if r->>'error' <> 'connector_disabled' then raise exception 'disabled activity: %', r; end if;
  if exists (select 1 from public.whoop_sleep_days where owner_id = b) then raise exception 'disabled stored'; end if;
  update private.connector_modes set mode = 'shadow' where owner_id = b;
  r := public.ingest_whoop_sleep(nights);
  if r->>'xp_awarded' <> '0' or r->>'stored' <> '1' then raise exception 'shadow: %', r; end if;
  if exists (select 1 from public.health_lights_out where owner_id = b) then raise exception 'shadow awarded'; end if;

  -- Anon cannot call the RPCs; authenticated cannot read private tables.
  if has_function_privilege('anon', 'public.ingest_whoop_sleep(jsonb)', 'EXECUTE') then raise exception 'anon can ingest sleep'; end if;
  if has_function_privilege('anon', 'public.ingest_whoop_activity(jsonb, jsonb)', 'EXECUTE') then raise exception 'anon can ingest activity'; end if;
  if has_table_privilege('authenticated', 'private.whoop_connections', 'SELECT') then raise exception 'tokens readable'; end if;
  if has_table_privilege('authenticated', 'private.whoop_config', 'SELECT') then raise exception 'config readable'; end if;
  if has_table_privilege('authenticated', 'public.whoop_activity_days', 'INSERT') then raise exception 'activity writable'; end if;
  raise notice 'whoop_sleep_sync_smoke: PASS';
end $$;
