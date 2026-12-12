-- Chore board smoke test. Run on TEST only; it rolls back. Picks an active couple that has no board this week.
begin;
do $$
declare
  b public.companion_bonds%rowtype;
  v_items jsonb; v_id uuid; v_r jsonb; v_n integer; v_slots integer;
  v_conn_before bigint; v_izzy_before bigint; v_week date;
begin
  select cb.* into b from public.companion_bonds cb
   where cb.status = 'active' and cb.companion_id is not null
     and not exists (select 1 from public.chore_items i where i.bond_id = cb.id and i.week_start = public.quest_week_start(public.quest_today()))
   limit 1;
  if not found then raise exception 'smoke: need an active couple without a board this week'; end if;

  -- Week boundary (Monday 05:00 America/Chicago): 04:59 is last week, 05:00 starts the new one.
  assert public.quest_week_start(public.quest_game_day('2026-12-14 10:59:00+00', 'America/Chicago')) = date '2026-12-07', 'Mon 04:59 is last week';
  assert public.quest_week_start(public.quest_game_day('2026-12-14 11:00:00+00', 'America/Chicago')) = date '2026-12-14', 'Mon 05:00 is the new week';
  assert public.quest_week_start(public.quest_game_day('2026-03-09 09:59:00+00', 'America/Chicago')) = date '2026-03-02', 'DST: Mon 04:59 CDT is last week';
  assert public.quest_week_start(public.quest_game_day('2026-03-09 10:00:00+00', 'America/Chicago')) = date '2026-03-09', 'DST: Mon 05:00 CDT';

  select coalesce(sum(times_per_week), 0) into v_slots from private.chore_catalog where active;

  -- Connor (inviter)
  perform set_config('request.jwt.claim.sub', b.inviter_id::text, true);
  perform set_config('request.jwt.claims', pg_catalog.json_build_object('sub', b.inviter_id, 'role', 'authenticated')::text, true);
  set local role authenticated;
  v_items := public.chore_board();
  v_week := (v_items->>'week_start')::date;
  assert (v_items->>'total')::integer = v_slots, 'board has one row per catalog slot';
  assert v_items->>'role' = 'adventurer', 'inviter is the adventurer';
  assert extract(isodow from v_week) = 1, 'week starts Monday';
  reset role;
  select coalesce(sum(amount), 0) into v_conn_before from public.xp_ledger where owner_id = b.inviter_id;
  select coalesce(sum(amount), 0) into v_izzy_before from public.companion_xp_ledger where owner_id = b.companion_id;

  set local role authenticated;
  v_id := (v_items->'items'->0->>'id')::uuid;
  v_r := public.chore_complete(v_id);
  assert (v_r->>'xp_awarded')::integer >= 1 and (v_r->>'already')::boolean is false, 'first finish pays';
  v_r := public.chore_complete(v_id);
  assert (v_r->>'already')::boolean and (v_r->>'xp_awarded')::integer = 0, 'second finish pays nothing';
  reset role;
  assert (select coalesce(sum(amount), 0) from public.xp_ledger where owner_id = b.inviter_id) > v_conn_before, 'Connor main ledger up';
  assert (select coalesce(sum(amount), 0) from public.companion_xp_ledger where owner_id = b.companion_id) = v_izzy_before, 'Izzy ledger untouched by Connor';

  -- Izzy (companion): cannot take what Connor holds, then finishes her own
  v_id := (v_items->'items'->1->>'id')::uuid;
  set local role authenticated;
  perform public.chore_claim(v_id);
  reset role;
  perform set_config('request.jwt.claim.sub', b.companion_id::text, true);
  perform set_config('request.jwt.claims', pg_catalog.json_build_object('sub', b.companion_id, 'role', 'authenticated')::text, true);
  set local role authenticated;
  begin
    perform public.chore_complete(v_id);
    raise exception 'smoke: partner finished a held chore';
  exception when insufficient_privilege then null;
  end;
  v_id := (v_items->'items'->2->>'id')::uuid;
  v_r := public.chore_complete(v_id);
  assert (v_r->>'xp_awarded')::integer >= 1, 'Izzy finish pays';
  reset role;
  assert (select coalesce(sum(amount), 0) from public.companion_xp_ledger where owner_id = b.companion_id) > v_izzy_before, 'Izzy companion ledger up';
  assert (select count(*) from public.companion_xp_ledger where owner_id = b.inviter_id and reason in ('chore', 'chore_clear')) = 0, 'Connor has no companion-ledger chore rows';

  -- Clear the board: Izzy takes the held one back from Connor's claim via release, then everyone finishes the rest.
  perform set_config('request.jwt.claim.sub', b.inviter_id::text, true);
  perform set_config('request.jwt.claims', pg_catalog.json_build_object('sub', b.inviter_id, 'role', 'authenticated')::text, true);
  set local role authenticated;
  for v_n in 0 .. (v_slots - 1) loop
    v_id := (v_items->'items'->v_n->>'id')::uuid;
    perform public.chore_complete(v_id);
  end loop;
  reset role;
  assert (select count(*) from public.chore_week_bonuses where bond_id = b.id and week_start = v_week) = 2, 'both people got the clear bonus once';
  assert (select count(*) from public.companion_xp_ledger where owner_id = b.companion_id and reason = 'chore_clear') = 1, 'Izzy bonus once';
  assert (select count(*) from public.quests where owner_id = b.inviter_id and title = 'Chore board cleared' and scheduled_for = public.quest_game_day(pg_catalog.now(), public.quest_timezone(b.inviter_id))) = 1, 'Connor bonus once';
  set local role authenticated;
  perform public.chore_complete((v_items->'items'->0->>'id')::uuid);
  reset role;
  assert (select count(*) from public.chore_week_bonuses where bond_id = b.id and week_start = v_week) = 2, 'no second bonus';
  assert (select count(*) from public.companion_xp_ledger where reason in ('chore', 'chore_clear') and amount < 1) = 0, 'no negative XP';
end $$;
rollback;
