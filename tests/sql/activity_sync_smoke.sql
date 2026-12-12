-- Activity sync smoke. Synthetic users and numbers only. Run inside a transaction and roll back.
do $$
declare
  a constant uuid := '00000000-0000-4000-8000-00000000da01';
  b constant uuid := '00000000-0000-4000-8000-00000000da02';
  t date := public.quest_today();
  r jsonb;
  n integer;
  life0 bigint;
  life1 bigint;
  days jsonb;
  ov jsonb;
begin
  insert into auth.users (id) values (a), (b);
  days := jsonb_build_array(
    jsonb_build_object('day', t, 'steps', 9420, 'active_calories', 410, 'activity_score', 78, 'active_minutes', 35, 'workout_count', null, 'workout_minutes', null),
    jsonb_build_object('day', t - 1, 'steps', 6200, 'active_calories', 280, 'activity_score', 71, 'active_minutes', 15, 'workout_count', 1, 'workout_minutes', 30));

  perform set_config('request.jwt.claim.sub', a::text, true);
  perform set_config('request.jwt.claim.role', 'authenticated', true);
  life0 := public.lifetime_xp_total(a);

  -- No mode row: same as Apple Health and Oura sleep. today steps 6 + today move 8 + yesterday move 8 (workout).
  r := public.ingest_activity_days('oura', days);
  if r->>'ok' <> 'true' or r->>'stored' <> '2' or r->>'credited' <> '3' or r->>'xp_awarded' <> '22' then raise exception 'first sync: %', r; end if;
  select count(*) into n from public.activity_awards where owner_id = a;
  if n <> 3 then raise exception 'award rows %', n; end if;
  life1 := public.lifetime_xp_total(a);
  if life1 - life0 <> 22 then raise exception 'lifetime xp delta %', life1 - life0; end if;

  -- Re-sync pays nothing.
  r := public.ingest_activity_days('oura', days);
  if r->>'xp_awarded' <> '0' or r->>'credited' <> '0' then raise exception 're-sync paid: %', r; end if;

  -- A second device for the same days never pays again; per-source rows stay separate.
  r := public.ingest_activity_days('whoop', jsonb_build_array(jsonb_build_object('day', t, 'steps', 12000, 'active_minutes', 60)));
  if r->>'xp_awarded' <> '0' then raise exception 'second device paid: %', r; end if;
  select count(*) into n from public.activity_days where owner_id = a and game_day = t;
  if n <> 2 then raise exception 'per-source rows %', n; end if;

  -- Apple Health wellness steps count toward the same step award (no second pay), and can earn it first.
  insert into public.wellness_readings (user_id, reading_date, steps) values (a, t - 2, 10000);
  r := public.ingest_activity_days('oura', jsonb_build_array(jsonb_build_object('day', t - 2, 'steps', 100)));
  if r->>'xp_awarded' <> '6' then raise exception 'wellness steps award: %', r; end if;
  r := public.ingest_activity_days('whoop', jsonb_build_array(jsonb_build_object('day', t - 2, 'steps', 15000)));
  if r->>'xp_awarded' <> '0' then raise exception 'wellness double pay: %', r; end if;

  -- Overview.
  ov := public.activity_overview();
  if (ov->>'steps')::int <> 12000 or (ov->>'step_goal')::int <> 8000 or (ov->>'earned_xp')::int <> 14 then raise exception 'overview: %', ov; end if;

  -- Input checks: bad source, bad shape, out of range, old days. Nothing written.
  r := public.ingest_activity_days('fitbit', days);
  if r->>'error' <> 'invalid' then raise exception 'bad source: %', r; end if;
  r := public.ingest_activity_days('oura', '{}'::jsonb);
  if r->>'error' <> 'invalid' then raise exception 'bad shape: %', r; end if;
  r := public.ingest_activity_days('oura', jsonb_build_array(jsonb_build_object('day', 'nope', 'steps', 1)));
  if r->>'error' <> 'invalid' then raise exception 'bad day: %', r; end if;
  r := public.ingest_activity_days('oura', jsonb_build_array(
    jsonb_build_object('day', t - 1, 'steps', 999999), jsonb_build_object('day', t - 90, 'steps', 20000)));
  if r->>'stored' <> '0' or r->>'xp_awarded' <> '0' then raise exception 'out of range stored: %', r; end if;
  if exists (select 1 from public.activity_awards where xp_awarded < 1) then raise exception 'non-positive xp'; end if;

  -- Days older than 2 game days are stored but never paid.
  r := public.ingest_activity_days('oura', jsonb_build_array(jsonb_build_object('day', t - 5, 'steps', 20000, 'active_minutes', 90)));
  if r->>'stored' <> '1' or r->>'xp_awarded' <> '0' then raise exception 'old day: %', r; end if;

  -- Partner isolation.
  perform set_config('request.jwt.claim.sub', b::text, true);
  execute 'set local role authenticated';
  select count(*) into n from public.activity_days;
  if n <> 0 then raise exception 'b saw a days'; end if;
  select count(*) into n from public.activity_awards;
  if n <> 0 then raise exception 'b saw a awards'; end if;
  ov := public.activity_overview();
  if (ov->>'steps')::int <> 0 or (ov->>'earned_xp')::int <> 0 then raise exception 'b overview: %', ov; end if;
  execute 'reset role';

  -- Disabled: nothing stored. Shadow: stored, 0 XP. Active: only from the next game day.
  insert into private.connector_modes (owner_id, connector) values (b, 'sleep');
  r := public.ingest_activity_days('oura', days);
  if r->>'error' <> 'connector_disabled' then raise exception 'disabled: %', r; end if;
  if exists (select 1 from public.activity_days where owner_id = b) then raise exception 'disabled stored'; end if;
  update private.connector_modes set mode = 'shadow' where owner_id = b;
  r := public.ingest_activity_days('oura', days);
  if r->>'xp_awarded' <> '0' or r->>'stored' <> '2' then raise exception 'shadow: %', r; end if;
  update private.connector_modes set mode = 'active', activated_at = now() where owner_id = b;
  r := public.ingest_activity_days('oura', days);
  if r->>'xp_awarded' <> '0' then raise exception 'active paid before the next game day: %', r; end if;
  if exists (select 1 from public.activity_awards where owner_id = b) then raise exception 'b awarded early'; end if;

  -- Grants.
  if has_function_privilege('anon', 'public.ingest_activity_days(text,jsonb)', 'EXECUTE') then raise exception 'anon can ingest'; end if;
  if has_function_privilege('anon', 'public.activity_overview()', 'EXECUTE') then raise exception 'anon overview'; end if;
  if has_table_privilege('authenticated', 'private.activity_config', 'SELECT') then raise exception 'config readable'; end if;
  if has_table_privilege('authenticated', 'public.activity_awards', 'INSERT') then raise exception 'awards writable'; end if;
  if has_table_privilege('anon', 'public.activity_days', 'SELECT') then raise exception 'anon reads days'; end if;
  raise notice 'activity_sync_smoke: PASS';
end $$;
