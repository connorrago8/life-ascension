-- Core Habits smoke. Runs in one transaction and rolls back, so it leaves nothing behind. Synthetic users only.
-- Disposable database or TEST (njqwwimzrsunheehnnnt). Never production.
begin;

do $$
declare
  c uuid := '00000000-0000-0000-0000-00000000c0a1';
  z uuid := '00000000-0000-0000-0000-00000000c0a2';
  r jsonb;
  xp0 bigint;
  s record;
  d date;
  today date;
begin
  insert into auth.users(id) values (c), (z);
  insert into public.companion_bonds(inviter_id, companion_id, status, token_hash, expires_at, accepted_at)
  values (c, z, 'active', 'habits-c0a1', now() + interval '2 days', now());
  xp0 := public.lifetime_xp_total(c);

  -- level curve matches lib/level.ts: 10 XP -> level 2, 25 -> 3, 70 -> 5, 175 -> 8
  assert private.core_habit_level(0) = 1 and private.core_habit_level(9) = 1 and private.core_habit_level(10) = 2
     and private.core_habit_level(25) = 3 and private.core_habit_level(70) = 5 and private.core_habit_level(175) = 8, 'level curve';

  -- READING (tier 1: 10 pages on 3 days; sum mode). Week of Mon 2026-11-02.
  r := private.core_habit_apply(c, 'reading', date '2026-11-02', 4, null, null);
  assert (r->>'qualified')::boolean = false and (r->>'xp_awarded')::int = 0, 'below 10 pages does not count: ' || r::text;
  r := private.core_habit_apply(c, 'reading', date '2026-11-02', 6, null, null);
  assert (r->>'newly_qualified')::boolean and (r->>'value')::int = 10 and (r->>'xp_awarded')::int = 2, 'manual logs add up: ' || r::text;
  r := private.core_habit_apply(c, 'reading', date '2026-11-02', 30, null, null);
  assert (r->>'xp_awarded')::int = 0 and (r->>'qualified_slots')::int = 1, 'same day pays once: ' || r::text;
  r := private.core_habit_apply(c, 'reading', date '2026-11-03', 10, null, null);
  assert (r->>'xp_awarded')::int = 2, r::text;
  r := private.core_habit_apply(c, 'reading', date '2026-11-04', 10, null, null);
  assert (r->>'met_now')::boolean and (r->>'xp_awarded')::int = 6 and (r->>'run')::int = 1 and (r->>'tier')::int = 1 and not (r->>'tier_up')::boolean, 'week 1 met: 2 + 4 bonus, run 1: ' || r::text;
  r := private.core_habit_apply(c, 'reading', date '2026-11-05', 10, null, null);
  assert (r->>'xp_awarded')::int = 0 and (r->>'qualified_slots')::int = 4, 'a 4th day pays nothing extra at tier 1: ' || r::text;
  -- week 2 (Mon 2026-11-09): still tier 1; meeting it makes run 2 and tiers up to 2 from next week
  perform private.core_habit_apply(c, 'reading', date '2026-11-09', 10, null, null);
  perform private.core_habit_apply(c, 'reading', date '2026-11-10', 10, null, null);
  r := private.core_habit_apply(c, 'reading', date '2026-11-11', 10, null, null);
  assert (r->>'met_now')::boolean and (r->>'run')::int = 2 and (r->>'tier_up')::boolean and (r->>'tier')::int = 2 and (r->>'period_tier')::int = 1, 'tier-up after 2 weeks in a row, this week unchanged: ' || r::text;
  -- week 3 runs at tier 2 (20 pages on 4 days)
  r := private.core_habit_apply(c, 'reading', date '2026-11-16', 10, null, null);
  assert (r->>'period_tier')::int = 2 and not (r->>'qualified')::boolean, '10 pages is below tier 2: ' || r::text;
  r := private.core_habit_apply(c, 'reading', date '2026-11-16', 10, null, null);
  assert (r->>'qualified')::boolean and (r->>'goal')::int = 4, r::text;
  -- skipped week 4 (Nov 23) then week 5 met: run restarts at 1, best run and tier stay
  perform private.core_habit_apply(c, 'reading', date '2026-11-30', 20, null, null);
  perform private.core_habit_apply(c, 'reading', date '2026-12-01', 20, null, null);
  perform private.core_habit_apply(c, 'reading', date '2026-12-02', 20, null, null);
  r := private.core_habit_apply(c, 'reading', date '2026-12-03', 20, null, null);
  assert (r->>'met_now')::boolean and (r->>'run')::int = 1 and (r->>'best_run')::int = 2 and (r->>'tier')::int = 2 and not (r->>'tier_up')::boolean, 'a gap resets the run, never the tier: ' || r::text;

  -- EXERCISE: no per-day XP (movement is paid by Move 20, golf and device quests). Only the weekly bonus pays.
  r := private.core_habit_apply(c, 'exercise', date '2026-11-02', 10, null, null);
  assert (r->>'xp_awarded')::int = 0 and (r->>'qualified')::boolean, 'exercise day pays 0: ' || r::text;
  r := private.core_habit_apply(c, 'exercise', date '2026-11-03', null, 20, 'move_20');
  assert (r->>'xp_awarded')::int = 0, r::text;
  r := private.core_habit_apply(c, 'exercise', date '2026-11-03', 10, null, null);
  assert (r->>'value')::int = 20, 'manual and auto for the same day are not added: ' || r::text;
  r := private.core_habit_apply(c, 'exercise', date '2026-11-04', null, 60, 'golf');
  assert (r->>'met_now')::boolean and (r->>'xp_awarded')::int = 6, 'weekly bonus only: ' || r::text;

  -- SLEEP: 6.5 h at tier 1, ceiling 9 h
  r := private.core_habit_apply(c, 'sleep', date '2026-11-02', null, 389, 'oura');
  assert not (r->>'qualified')::boolean, 'under 6.5 h: ' || r::text;
  r := private.core_habit_apply(c, 'sleep', date '2026-11-02', null, 570, 'oura');
  assert not (r->>'qualified')::boolean, 'over 9 h is outside 7 to 9: ' || r::text;
  r := private.core_habit_apply(c, 'sleep', date '2026-11-02', null, 480, 'oura');
  assert (r->>'qualified')::boolean and (r->>'xp_awarded')::int = 2, r::text;

  -- SKILL / FRIENDS / GRATITUDE start at one
  r := private.core_habit_apply(c, 'skill', date '2026-11-02', 1, null, null);
  assert (r->>'met_now')::boolean and (r->>'xp_awarded')::int = 6, 'skill: 3 + 3 bonus: ' || r::text;
  r := private.core_habit_apply(c, 'friends', date '2026-11-02', 1, null, null);
  assert (r->>'met_now')::boolean and (r->>'xp_awarded')::int = 7, 'friends: 4 + 3 bonus: ' || r::text;
  r := private.core_habit_apply(c, 'gratitude', date '2026-11-02', 1, null, null);
  assert (r->>'qualified')::boolean and (r->>'goal')::int = 3 and (r->>'xp_awarded')::int = 2, r::text;

  -- SAVINGS (monthly, percent only). 1 = any amount.
  r := private.core_habit_apply(c, 'savings', date '2026-11-15', 1, null, null);
  assert (r->>'met_now')::boolean and (r->>'xp_awarded')::int = 5 and (r->>'run')::int = 1 and (r->>'tier_up')::boolean and (r->>'tier')::int = 2, 'first saving month: ' || r::text;
  r := private.core_habit_apply(c, 'savings', date '2026-12-05', 1, null, null);
  assert (r->>'period_tier')::int = 2 and not (r->>'qualified')::boolean, 'tier 2 needs 5 percent: ' || r::text;
  r := private.core_habit_apply(c, 'savings', date '2026-12-06', 5, null, null);
  assert (r->>'met_now')::boolean and (r->>'xp_awarded')::int = 6 and (r->>'run')::int = 2 and (r->>'tier')::int = 3 and (r->>'tier_up')::boolean, 'second month: ' || r::text;

  -- every award is real XP through the normal ledger and never negative
  assert public.lifetime_xp_total(c) - xp0 = (select sum(xp_total) from public.core_habit_state where owner_id = c), 'lifetime XP matches habit XP';
  assert not exists (select 1 from public.xp_ledger where owner_id = c and amount < 0), 'no negative XP';

  -- Public RPCs as the signed-in owner: auto evidence, validation, idempotency
  today := public.quest_today();
  insert into public.life_lever_ticks(owner_id, lever_key, game_day, kind) values (c, 'move_20', today, 'done');
  perform set_config('request.jwt.claim.sub', c::text, true);
  execute 'set local role authenticated';
  r := public.core_habits_evaluate();
  r := public.core_habits_state();
  assert jsonb_array_length(r->'habits') = 7, 'seven habits';
  execute 'reset role';
  select * into s from public.core_habit_slots where owner_id = c and habit_key = 'exercise' and slot_day = today;
  assert s.auto_value = 20 and s.auto_source = 'move_20' and s.xp_awarded = 0, 'Move 20 counts as exercise evidence with no habit XP';

  -- Monarch hook (synthetic rows, rolled back): savings percent comes from income vs savings-category transfers. Only the percent is kept.
  insert into public.finance_transactions(owner_id, source, external_id, posted_on, merchant, category, account_label, amount, row_hash, import_id)
  values (c, 'monarch_mcp', 'syn-inc', today, 'Synthetic Employer', 'Paycheck', 'Synthetic Checking', 2000.00, repeat('a', 64), gen_random_uuid()),
         (c, 'monarch_mcp', 'syn-sav', today, 'Synthetic Transfer', 'Savings', 'Synthetic Checking', -2.00, repeat('b', 64), gen_random_uuid());
  perform set_config('request.jwt.claim.sub', c::text, true);
  execute 'set local role authenticated';
  r := public.core_habits_evaluate();
  execute 'reset role';
  select * into s from public.core_habit_slots where owner_id = c and habit_key = 'savings' and slot_day = date_trunc('month', today)::date;
  assert s.auto_source = 'monarch' and s.auto_value = 1, 'a tiny saving still counts as any amount (1 percent): ' || coalesce(s.auto_value::text, 'null');
  perform set_config('request.jwt.claim.sub', c::text, true);
  execute 'set local role authenticated';
  r := public.core_habits_log('friends', 1, today, '00000000-0000-0000-0000-0000000000f1', 'manual');
  assert (r->>'ok')::boolean and not (r->>'already')::boolean, r::text;
  r := public.core_habits_log('friends', 1, today, '00000000-0000-0000-0000-0000000000f1', 'manual');
  assert (r->>'already')::boolean and (r->>'xp_awarded')::int = 0, 'replay pays nothing: ' || r::text;
  begin perform public.core_habits_log('friends', 1, today + 1, gen_random_uuid(), 'manual'); assert false, 'future day accepted'; exception when sqlstate '22023' then null; end;
  begin perform public.core_habits_log('friends', 2, today, gen_random_uuid(), 'manual'); assert false, 'value over the cap accepted'; exception when sqlstate '22023' then null; end;
  begin perform public.core_habits_log('golf', 1, today, gen_random_uuid(), 'manual'); assert false, 'unknown habit accepted'; exception when sqlstate '22023' then null; end;
  begin perform public.core_habits_log('friends', 1, today, gen_random_uuid(), 'monarch'); assert false, 'client cannot claim an auto source'; exception when sqlstate '22023' then null; end;
  execute 'reset role';

  -- The partner (Izzy) is refused everywhere and cannot read any row
  perform set_config('request.jwt.claim.sub', z::text, true);
  execute 'set local role authenticated';
  begin perform public.core_habits_state(); assert false, 'companion read state'; exception when sqlstate '42501' then null; end;
  begin perform public.core_habits_evaluate(); assert false, 'companion evaluate'; exception when sqlstate '42501' then null; end;
  begin perform public.core_habits_log('friends', 1, today, gen_random_uuid(), 'manual'); assert false, 'companion log'; exception when sqlstate '42501' then null; end;
  assert (select count(*) from public.core_habit_state) = 0 and (select count(*) from public.core_habit_slots) = 0, 'companion sees no rows';
  execute 'reset role';
  -- and the owner cannot write the tables directly
  perform set_config('request.jwt.claim.sub', c::text, true);
  execute 'set local role authenticated';
  begin update public.core_habit_state set tier = 8 where owner_id = c; assert false, 'direct write allowed'; exception when insufficient_privilege then null; end;
  execute 'reset role';
end $$;

rollback;
select 'core habits smoke passed' as result;
