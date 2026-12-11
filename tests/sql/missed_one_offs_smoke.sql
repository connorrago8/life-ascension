-- Rolled-back TEST smoke for missed one-offs. The caller must reach ROLLBACK.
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
  ('00000000-0000-4000-8000-00000000f501'),
  ('00000000-0000-4000-8000-00000000f502');

insert into public.companion_bonds (inviter_id, companion_id, status, token_hash, expires_at, accepted_at)
values (
  '00000000-0000-4000-8000-00000000f501',
  '00000000-0000-4000-8000-00000000f502',
  'active',
  'missed-one-off-smoke-token',
  pg_catalog.now() + interval '1 day',
  pg_catalog.now()
);

select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-00000000f501', true);
select set_config('request.jwt.claim.role', 'authenticated', true);
set local role authenticated;

do $$
declare
  v_owner uuid := '00000000-0000-4000-8000-00000000f501';
  v_izzy uuid := '00000000-0000-4000-8000-00000000f502';
  v_today date := public.quest_today();
  v_day2 uuid;
  v_day3 uuid;
  v_dismiss uuid;
  v_move uuid;
  v_inst uuid;
  v_first jsonb;
  v_second jsonb;
  v_moved jsonb;
  v_rows int;
  v_xp int;
  v_notice text;
begin
  if auth.uid() <> v_owner then raise exception 'auth.uid did not follow the owner'; end if;

  v_day2 := public.create_scheduled_quest('Window bowling', 'home', 'once', v_today - 2, 'scheduled');
  select id into v_inst from public.quest_instances where quest_id = v_day2;
  v_first := public.set_quest_instance_status_v2(v_inst, 'complete');
  if coalesce((v_first->>'xp_awarded')::int, 0) <= 0 then
    raise exception 'day 2 completion did not pay: %', v_first;
  end if;
  v_second := public.set_quest_instance_status_v2(v_inst, 'complete');
  if coalesce((v_second->>'xp_awarded')::int, 0) <> 0 then
    raise exception 'day 2 paid twice: %', v_second;
  end if;

  v_day3 := public.create_scheduled_quest('Old bowling', 'home', 'once', v_today - 3, 'scheduled');
  select id into v_inst from public.quest_instances where quest_id = v_day3;
  begin
    perform public.set_quest_instance_status_v2(v_inst, 'complete');
    raise exception 'day 3 still had a completion path';
  exception when others then
    if sqlerrm <> 'This quest is outside the completion window' then
      raise exception 'unexpected day 3 error: %', sqlerrm;
    end if;
  end;

  v_dismiss := public.create_scheduled_quest('Brush teeth once', 'hygiene', 'once', v_today - 4, 'scheduled');
  select id into v_inst from public.quest_instances where quest_id = v_dismiss;
  reset role;
  insert into public.companion_quests (bond_id, from_user, to_user, title, status, quest_id, instance_id, accepted_at)
  select id, v_izzy, v_owner, 'Brush teeth once', 'accepted', v_dismiss, v_inst, pg_catalog.now()
    from public.companion_bonds where token_hash = 'missed-one-off-smoke-token';
  execute 'set local role authenticated';
  perform public.dismiss_missed_quest(v_inst);
  if (select status from public.quest_instances where id = v_inst) <> 'dismissed' then
    raise exception 'dismiss did not keep a history status';
  end if;
  select count(*) into v_xp from public.xp_ledger where instance_id = v_inst;
  if v_xp <> 0 then raise exception 'dismiss wrote % xp rows', v_xp; end if;
  if (select count(*) from public.quests where id = v_dismiss) <> 1 then
    raise exception 'dismiss deleted the quest';
  end if;

  v_move := public.create_scheduled_quest('Reschedule bowling', 'home', 'once', v_today - 5, 'scheduled');
  select id into v_inst from public.quest_instances where quest_id = v_move;
  v_moved := public.reschedule_missed_quest(v_inst, v_today);
  if coalesce((v_moved->>'xp_awarded')::int, 0) <> 0 or (v_moved->>'due') <> v_today::text then
    raise exception 'reschedule changed XP or due date: %', v_moved;
  end if;
  v_first := public.set_quest_instance_status_v2(v_inst, 'complete');
  if coalesce((v_first->>'xp_awarded')::int, 0) <= 0 then
    raise exception 'rescheduled completion did not pay once: %', v_first;
  end if;
  v_second := public.set_quest_instance_status_v2(v_inst, 'complete');
  if coalesce((v_second->>'xp_awarded')::int, 0) <> 0 then
    raise exception 'rescheduled completion paid twice: %', v_second;
  end if;

  perform set_config('request.jwt.claim.sub', v_izzy::text, true);
  if auth.uid() <> v_izzy then raise exception 'could not switch to Izzy'; end if;
  select count(*) into v_rows from public.quests;
  if v_rows <> 0 then raise exception 'Izzy read % owner quests', v_rows; end if;
  select count(*) into v_rows from public.quest_instances;
  if v_rows <> 0 then raise exception 'Izzy read % owner instances', v_rows; end if;
  select board_notice into v_notice from public.companion_quests where from_user = v_izzy and title = 'Brush teeth once';
  if v_notice <> 'missed' then raise exception 'Izzy did not see the missed notice: %', v_notice; end if;
end $$;

select 'missed_one_offs_smoke_ok' as result;
rollback;
