-- Chore board round 2 smoke test: tag team, room clear, undo (own XP only), thank-you hearts. TEST only; it rolls back.
begin;
do $$
declare
  b public.companion_bonds%rowtype;
  v_board jsonb; v_a uuid; v_b uuid; v_e uuid; v_r jsonb; v_izzy bigint; v_conn bigint;
begin
  select cb.* into b from public.companion_bonds cb
   where cb.status = 'active' and cb.companion_id is not null
     and not exists (select 1 from public.chore_items i where i.bond_id = cb.id and i.week_start = public.quest_week_start(public.quest_today()))
   limit 1;
  if not found then raise exception 'smoke: need an active couple without a board this week'; end if;

  perform set_config('request.jwt.claim.sub', b.inviter_id::text, true);
  perform set_config('request.jwt.claims', pg_catalog.json_build_object('sub', b.inviter_id, 'role', 'authenticated')::text, true);
  set local role authenticated;
  v_board := public.chore_board();
  v_a := (select (x->>'id')::uuid from jsonb_array_elements(v_board->'items') x where x->>'key' = 'bath_towels' limit 1);
  v_e := (select (x->>'id')::uuid from jsonb_array_elements(v_board->'items') x where x->>'key' = 'entry_reset' limit 1);
  v_b := (select (x->>'id')::uuid from jsonb_array_elements(v_board->'items') x where x->>'key' = 'bed_sheets' limit 1);

  -- Connor finishes one chore: no tag team yet.
  v_r := public.chore_complete(v_a);
  assert (v_r->>'tag_xp')::int = 0, 'no tag team with one person';
  reset role;
  select coalesce(sum(amount), 0) into v_conn from public.xp_ledger where owner_id = b.inviter_id;

  -- Izzy finishes one the same day: tag team pays both once.
  perform set_config('request.jwt.claim.sub', b.companion_id::text, true);
  perform set_config('request.jwt.claims', pg_catalog.json_build_object('sub', b.companion_id, 'role', 'authenticated')::text, true);
  set local role authenticated;
  v_r := public.chore_complete(v_b);
  assert (v_r->>'tag_xp')::int = 2, 'Izzy gets tag team +2';
  -- A heart for Connor's chore pays nothing.
  perform public.chore_thank(v_a, true);
  reset role;
  assert (select count(*) from public.chore_events where bond_id = b.id and kind = 'tag_team' and reversed_at is null) = 2, 'tag team paid to both, once';
  assert (select coalesce(sum(amount), 0) from public.xp_ledger where owner_id = b.inviter_id) = v_conn + 2, 'Connor got +2 tag XP on his own ledger';
  assert (select count(*) from public.chore_thanks where item_id = v_a) = 1, 'heart saved';
  select coalesce(sum(amount), 0) into v_izzy from public.companion_xp_ledger where owner_id = b.companion_id;

  -- Izzy cannot undo Connor's chore.
  set local role authenticated;
  begin
    perform public.chore_undo(v_a);
    raise exception 'smoke: partner undid someone else''s chore';
  exception when insufficient_privilege then null;
  end;
  -- Izzy undoes her own: only her XP goes, Connor's tag XP stays.
  v_r := public.chore_undo(v_b);
  assert (v_r->>'xp_reversed')::int >= 1, 'her own XP reversed';
  reset role;
  assert (select coalesce(sum(amount), 0) from public.companion_xp_ledger where owner_id = b.companion_id) < v_izzy, 'Izzy ledger went down by her own XP';
  assert (select coalesce(sum(amount), 0) from public.xp_ledger where owner_id = b.inviter_id) = v_conn + 2, 'Connor untouched by Izzy undo';
  assert (select count(*) from public.companion_xp_ledger where amount < 0) = 0, 'no negative ledger rows';

  -- Entry has one chore: Connor finishing it clears the room, +3 for him only, once.
  perform set_config('request.jwt.claim.sub', b.inviter_id::text, true);
  perform set_config('request.jwt.claims', pg_catalog.json_build_object('sub', b.inviter_id, 'role', 'authenticated')::text, true);
  set local role authenticated;
  v_r := public.chore_complete(v_e);
  assert (v_r->>'room_xp')::int = 3, 'room cleared pays +3';
  v_r := public.chore_complete(v_e);
  assert (v_r->>'already')::boolean and (v_r->>'room_xp')::int = 0, 'room clear pays once';
  reset role;
  assert (select count(*) from public.chore_events where bond_id = b.id and kind = 'room_clear' and reversed_at is null) = 1, 'one room_clear event';
  assert (select count(*) from public.companion_xp_ledger where owner_id = b.companion_id and reason = 'chore_room') = 0, 'Izzy got no room XP';
end $$;
rollback;
