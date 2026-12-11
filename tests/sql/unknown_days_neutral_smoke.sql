-- Rolled-back TEST smoke for unknown days. The caller must reach ROLLBACK.
-- Synthetic users only. Does not keep rows.
begin;

do $$
declare
  v_early date := public.quest_game_day(timestamptz '2026-11-29 04:59:00 America/Chicago', 'America/Chicago');
  v_on_time date := public.quest_game_day(timestamptz '2026-11-29 05:00:00 America/Chicago', 'America/Chicago');
begin
  if v_early <> date '2026-11-28' or v_on_time <> date '2026-11-29' then
    raise exception '5 AM Chicago boundary failed: % / %', v_early, v_on_time;
  end if;
end $$;

insert into auth.users (id) values
  ('00000000-0000-4000-8000-00000000e501'),
  ('00000000-0000-4000-8000-00000000e502');

insert into public.companion_bonds (inviter_id, companion_id, status, token_hash, expires_at, accepted_at)
values (
  '00000000-0000-4000-8000-00000000e501',
  '00000000-0000-4000-8000-00000000e502',
  'active',
  'unknown-days-smoke-token',
  pg_catalog.now() + interval '1 day',
  pg_catalog.now()
);

-- Seed nights as the table owner. Authenticated clients insert only through record_lights_out.
do $$
declare
  v_owner uuid := '00000000-0000-4000-8000-00000000e501';
  v_today date := public.quest_game_day(pg_catalog.now(), 'America/Chicago');
  i int;
begin
  for i in 8..10 loop
    insert into public.health_lights_out (owner_id, game_day, request_id, prior_streak, xp_awarded)
    values (v_owner, v_today - i, ('00000000-0000-4000-8000-00000000e5' || lpad(i::text, 2, '0'))::uuid, 0, 5);
  end loop;
end $$;

select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-00000000e501', true);
select set_config('request.jwt.claim.role', 'authenticated', true);
set local role authenticated;

do $$
declare
  v_owner uuid := '00000000-0000-4000-8000-00000000e501';
  v_izzy uuid := '00000000-0000-4000-8000-00000000e502';
  v_today date := public.quest_today();
  v_eval jsonb;
  v_manual jsonb;
  v_again jsonb;
  v_spend jsonb;
  v_spend_again jsonb;
  v_rows int;
  i int;
begin
  if auth.uid() <> v_owner then
    raise exception 'auth.uid did not follow the owner';
  end if;
  if (select count(*) from public.health_lights_out where owner_id = v_owner and game_day between v_today - 10 and v_today - 8) <> 3 then
    raise exception 'seeded nights were not visible';
  end if;

  v_eval := public.specialist_evaluate('health');
  if v_eval->>'outcome' = 'simplify' or v_eval->>'suggested_size' = 'small' then
    raise exception 'three unsynced nights were a setback: %', v_eval;
  end if;

  -- A gap night stays in the prior-night bonus. Five credited nights around one unknown night pay 10 once.
  reset role;
  for i in 1..6 loop
    if i <> 2 then
      insert into public.health_lights_out (owner_id, game_day, request_id, prior_streak, xp_awarded)
      values (v_owner, v_today - i, ('00000000-0000-4000-8000-00000000e6' || lpad(i::text, 2, '0'))::uuid, 0, 5);
    end if;
  end loop;
  execute 'set local role authenticated';
  v_manual := public.record_lights_out(v_today, '00000000-0000-4000-8000-00000000e611');
  if (v_manual->>'already')::boolean or (v_manual->>'prior_streak')::int <> 8 or (v_manual->>'xp_awarded')::int <> 10 then
    raise exception 'unknown night did not keep the lights-out streak: %', v_manual;
  end if;
  v_again := public.record_lights_out(v_today, '00000000-0000-4000-8000-00000000e612');
  if (v_again->>'already')::boolean is not true or (v_again->>'xp_awarded')::int <> 0 then
    raise exception 'later sync paid again: %', v_again;
  end if;

  v_spend := public.record_no_spend_manual(v_today, '00000000-0000-4000-8000-00000000e621');
  if (v_spend->>'already')::boolean or coalesce((v_spend->>'xp_awarded')::int, 0) <= 0 then
    raise exception 'manual no-spend did not pay once: %', v_spend;
  end if;
  v_spend_again := public.record_no_spend_manual(v_today, '00000000-0000-4000-8000-00000000e622');
  if coalesce((v_spend_again->>'xp_awarded')::int, 0) <> 0 then
    raise exception 'second manual no-spend paid: %', v_spend_again;
  end if;

  perform set_config('request.jwt.claim.sub', v_izzy::text, true);
  if auth.uid() <> v_izzy then
    raise exception 'could not switch to the companion';
  end if;
  select count(*) into v_rows from public.health_lights_out;
  if v_rows <> 0 then raise exception 'Izzy read % lights-out rows', v_rows; end if;
  select count(*) into v_rows from public.finance_transactions;
  if v_rows <> 0 then raise exception 'Izzy read % finance rows', v_rows; end if;
  select count(*) into v_rows from public.finance_no_spend_days;
  if v_rows <> 0 then raise exception 'Izzy read % no-spend rows', v_rows; end if;
  begin
    perform public.record_no_spend_manual(public.quest_today(), '00000000-0000-4000-8000-00000000e623');
    raise exception 'Izzy was allowed to add a no-spend day';
  exception when insufficient_privilege then
    null;
  when others then
    if sqlerrm <> 'Finance import is owner-only' then
      raise exception 'unexpected companion denial: %', sqlerrm;
    end if;
  end;
end $$;

select 'unknown_days_neutral_smoke_ok' as result;
rollback;
