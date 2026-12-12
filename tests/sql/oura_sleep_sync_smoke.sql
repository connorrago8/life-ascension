-- Oura sleep sync smoke. Synthetic users and nights only. Run inside a transaction and roll back.
do $$
declare
  a constant uuid := '00000000-0000-4000-8000-00000000d901';
  b constant uuid := '00000000-0000-4000-8000-00000000d902';
  t date := public.quest_today();
  r jsonb;
  n integer;
  nights jsonb;
  late jsonb;
  short jsonb;
  ov jsonb;
begin
  insert into auth.users (id) values (a), (b);
  nights := jsonb_build_array(jsonb_build_object('id', 'syn-1', 'type', 'long_sleep',
    'bedtime_start', ((t - 1) + time '22:30') at time zone 'America/Chicago',
    'bedtime_end', (t + time '06:45') at time zone 'America/Chicago',
    'total_sleep_duration', 27000, 'score', 82));
  late := jsonb_build_array(jsonb_build_object('id', 'syn-2', 'type', 'long_sleep',
    'bedtime_start', ((t - 2) + time '23:40') at time zone 'America/Chicago',
    'bedtime_end', ((t - 1) + time '07:00') at time zone 'America/Chicago',
    'total_sleep_duration', 25000, 'score', 70));
  short := jsonb_build_array(jsonb_build_object('id', 'syn-3', 'type', 'sleep',
    'bedtime_start', ((t - 1) + time '14:00') at time zone 'America/Chicago',
    'bedtime_end', ((t - 1) + time '14:40') at time zone 'America/Chicago',
    'total_sleep_duration', 2400));

  perform set_config('request.jwt.claim.sub', a::text, true);
  perform set_config('request.jwt.claim.role', 'authenticated', true);

  -- No mode row: same as Apple Health. Asleep 10:30 PM earns Lights Out once.
  r := public.ingest_oura_sleep(nights || late || short);
  if (r->>'xp_awarded')::int < 5 or r->>'credited' <> '1' or r->>'stored' <> '2' then raise exception 'first sync: %', r; end if;
  r := public.ingest_oura_sleep(nights || late || short);
  if r->>'xp_awarded' <> '0' or r->>'credited' <> '0' then raise exception 're-sync awarded again: %', r; end if;
  select count(*) into n from public.health_lights_out where owner_id = a;
  if n <> 1 then raise exception 'lights out rows %', n; end if;
  if not exists (select 1 from public.health_sleep_ingest where owner_id = a and game_day = t - 2 and source = 'oura' and credited = false) then
    raise exception 'late night not recorded as uncredited';
  end if;
  if exists (select 1 from public.health_lights_out where owner_id = a and xp_awarded < 0) then raise exception 'negative xp'; end if;

  -- Bad input is rejected without writing.
  r := public.ingest_oura_sleep(jsonb_build_array(jsonb_build_object('id','x','type','long_sleep','bedtime_start','nope')));
  if r->>'error' <> 'invalid' then raise exception 'invalid input: %', r; end if;

  -- Status and overview.
  perform public.record_connector_sync('oura', null, 2);
  ov := public.connector_sync_overview();
  if ov->0->>'connector' <> 'oura' or ov->0->>'status' <> 'not_connected' then raise exception 'overview: %', ov; end if;
  perform public.oura_save_connection('v1.aaaa.bbbb.cccc', null, now() + interval '1 day', true);
  ov := public.connector_sync_overview();
  if ov->0->>'status' <> 'ok' or ov->0->>'last_synced_at' is null then raise exception 'overview ok: %', ov; end if;
  perform public.record_connector_sync('oura', 'source_failed', 0);
  ov := public.connector_sync_overview();
  if ov->0->>'status' <> 'error' or ov->0->>'last_synced_at' is null then raise exception 'overview error: %', ov; end if;

  -- Partner isolation: b sees none of a's rows and no connection.
  perform set_config('request.jwt.claim.sub', b::text, true);
  execute 'set local role authenticated';
  select count(*) into n from public.oura_sleep_days;
  if n <> 0 then raise exception 'b saw a sleep days'; end if;
  select count(*) into n from public.connector_sync_status;
  if n <> 0 then raise exception 'b saw a sync status'; end if;
  if public.oura_connection() is not null then raise exception 'b read a connection'; end if;
  execute 'reset role';

  -- Disabled: nothing stored. Shadow: stored, 0 XP.
  insert into private.connector_modes (owner_id, connector) values (b, 'sleep');
  r := public.ingest_oura_sleep(nights);
  if r->>'error' <> 'connector_disabled' then raise exception 'disabled: %', r; end if;
  if exists (select 1 from public.oura_sleep_days where owner_id = b) then raise exception 'disabled stored'; end if;
  update private.connector_modes set mode = 'shadow' where owner_id = b;
  r := public.ingest_oura_sleep(nights);
  if r->>'xp_awarded' <> '0' or r->>'stored' <> '1' then raise exception 'shadow: %', r; end if;
  if exists (select 1 from public.health_lights_out where owner_id = b) then raise exception 'shadow awarded'; end if;

  -- Anon cannot call the RPCs; authenticated cannot read private tables.
  if has_function_privilege('anon', 'public.ingest_oura_sleep(jsonb)', 'EXECUTE') then raise exception 'anon can ingest'; end if;
  if has_table_privilege('authenticated', 'private.oura_connections', 'SELECT') then raise exception 'tokens readable'; end if;
  raise notice 'oura_sleep_sync_smoke: PASS';
end $$;
