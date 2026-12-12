-- Reverse 20261211223000_chore_board_round2.sql. TEST only. Run it BEFORE 20261211220000_chore_board_down.sql.
-- Restores the round-1 chore_board and chore_complete, removes the round-2 tables and columns, and takes back the
-- XP that round 2 paid: room-clear and tag-team bonuses (Connor's quests, Izzy's companion_xp_ledger rows with reason
-- chore_room / chore_tag). Chore XP and board-clear bonuses stay; round 1's rollback removes those.
drop function if exists public.chore_thank(uuid, boolean);
drop function if exists public.chore_undo(uuid);
create or replace function public.chore_board() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  u uuid := auth.uid();
  b public.companion_bonds%rowtype;
  v_tz text; v_day date; v_week date;
  v_cfg private.chore_config%rowtype;
  v_items jsonb; v_total integer; v_done integer; v_mine integer; v_theirs integer;
  v_my_xp integer; v_bonus integer;
begin
  if u is null then raise exception 'Sign-in required' using errcode = '28000'; end if;
  b := public._couple_active_bond();
  v_tz := public.quest_timezone(b.inviter_id);
  v_day := public.quest_game_day(pg_catalog.now(), v_tz);
  v_week := public.quest_week_start(v_day);
  perform private.chore_ensure_week(b.id, v_week);
  select * into v_cfg from private.chore_config where id;

  select coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
      'id', i.id, 'key', i.chore_key, 'slot', i.slot, 'slots', i.slots, 'name', i.name, 'area', i.area,
      'xp', coalesce(c.xp, i.xp_snapshot), 'claimed_by', i.claimed_by, 'done_by', i.done_by, 'done_at', i.done_at)
      order by i.sort, i.name, i.slot), '[]'::jsonb),
    count(*), count(*) filter (where i.done_at is not null),
    count(*) filter (where i.done_by = u), count(*) filter (where i.done_by is not null and i.done_by <> u),
    coalesce(sum(i.xp_awarded) filter (where i.done_by = u), 0)
  into v_items, v_total, v_done, v_mine, v_theirs, v_my_xp
  from public.chore_items i
  left join private.chore_catalog c on c.key = i.chore_key
  where i.bond_id = b.id and i.week_start = v_week;

  select coalesce(sum(xp_awarded), 0) into v_bonus from public.chore_week_bonuses
    where bond_id = b.id and week_start = v_week and user_id = u;

  return pg_catalog.jsonb_build_object(
    'me', u,
    'role', case when b.inviter_id = u then 'adventurer' else 'companion' end,
    'week_start', v_week,
    'resets_at', (((v_week + 7)::timestamp + interval '5 hours') at time zone v_tz),
    'time_zone', v_tz,
    'items', v_items, 'total', v_total, 'done', v_done,
    'my_done', v_mine, 'partner_done', v_theirs,
    'my_xp', v_my_xp + v_bonus, 'my_bonus_xp', v_bonus,
    'cleared', v_total > 0 and v_done = v_total,
    'clear_bonus_xp', v_cfg.clear_bonus_xp);
end $$;;
create or replace function public.chore_complete(p_item uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  u uuid := auth.uid(); b public.companion_bonds%rowtype; it public.chore_items%rowtype;
  v_tz text; v_day date; v_week date;
  v_cfg private.chore_config%rowtype;
  v_xp integer; v_pay jsonb; v_remaining integer;
  v_person uuid; v_bonus_pay jsonb; v_my_bonus integer := 0; v_cleared boolean := false;
begin
  if u is null then raise exception 'Sign-in required' using errcode = '28000'; end if;
  b := public._couple_active_bond();
  v_tz := public.quest_timezone(b.inviter_id);
  v_day := public.quest_game_day(pg_catalog.now(), v_tz);
  v_week := public.quest_week_start(v_day);
  -- One writer at a time per couple and week, so the last two finishes cannot both miss the board clearing.
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('chore-board:' || b.id::text || ':' || v_week::text, 0));
  select * into it from public.chore_items where id = p_item and bond_id = b.id for update;
  if not found then raise exception 'Chore not found' using errcode = 'P0002'; end if;
  if it.week_start <> v_week then raise exception 'That board has reset' using errcode = '22023'; end if;
  if it.done_at is not null then
    return pg_catalog.jsonb_build_object('ok', true, 'already', true, 'xp_awarded', 0, 'bonus_xp', 0, 'cleared', false);
  end if;
  if it.claimed_by is not null and it.claimed_by <> u then
    raise exception 'Your partner already claimed this one' using errcode = '42501';
  end if;

  select coalesce((select c.xp from private.chore_catalog c where c.key = it.chore_key), it.xp_snapshot) into v_xp;
  v_pay := private.chore_pay(b, u, 'Chore: ' || it.name, it.area, v_xp, v_day, 'chore', 'chore:' || it.id::text);
  if coalesce((v_pay->>'paid')::boolean, false) is not true then
    raise exception 'Chore XP was not recorded' using errcode = '23505';
  end if;
  update public.chore_items set
    claimed_by = coalesce(claimed_by, u), claimed_at = coalesce(claimed_at, pg_catalog.now()),
    done_by = u, done_at = pg_catalog.now(), xp_awarded = v_xp,
    quest_id = (v_pay->>'quest_id')::uuid, instance_id = (v_pay->>'instance_id')::uuid, ledger_id = (v_pay->>'ledger_id')::uuid
  where id = it.id;

  select count(*) into v_remaining from public.chore_items
    where bond_id = b.id and week_start = v_week and done_at is null;
  if v_remaining = 0 then
    v_cleared := true;
    select * into v_cfg from private.chore_config where id;
    if v_cfg.clear_bonus_xp >= 1 then
      for v_person in
        select distinct i.done_by from public.chore_items i
        where i.bond_id = b.id and i.week_start = v_week and i.done_by is not null
      loop
        if exists (select 1 from public.chore_week_bonuses w
                   where w.bond_id = b.id and w.week_start = v_week and w.user_id = v_person) then
          continue;
        end if;
        v_bonus_pay := private.chore_pay(b, v_person, 'Chore board cleared', 'Weekly bonus', v_cfg.clear_bonus_xp, v_day,
          'chore_clear', 'chore-clear:' || b.id::text || ':' || v_week::text || ':' || v_person::text);
        if coalesce((v_bonus_pay->>'paid')::boolean, false) then
          insert into public.chore_week_bonuses (bond_id, week_start, user_id, xp_awarded, quest_id, ledger_id)
          values (b.id, v_week, v_person, v_cfg.clear_bonus_xp, (v_bonus_pay->>'quest_id')::uuid, (v_bonus_pay->>'ledger_id')::uuid)
          on conflict do nothing;
          if v_person = u then v_my_bonus := v_cfg.clear_bonus_xp; end if;
        end if;
      end loop;
    end if;
  end if;
  return pg_catalog.jsonb_build_object('ok', true, 'already', false, 'xp_awarded', v_xp, 'bonus_xp', v_my_bonus, 'cleared', v_cleared);
end $$;;
delete from public.quests where id in (select quest_id from public.chore_events where kind in ('room_clear', 'tag_team') and quest_id is not null);
delete from public.companion_xp_ledger where reason in ('chore_room', 'chore_tag');
drop function if exists private.chore_bonus(public.companion_bonds, uuid, text, date, date, text, integer, uuid, text);
alter table public.companion_xp_ledger drop constraint if exists companion_xp_ledger_reason_check;
alter table public.companion_xp_ledger add constraint companion_xp_ledger_reason_check
  check (reason in ('couple_quest', 'chore', 'chore_clear'));
drop table if exists public.chore_thanks;
drop table if exists public.chore_events;
alter table private.chore_config drop column if exists room_clear_xp, drop column if exists tag_team_xp, drop column if exists undo_window_days;
notify pgrst, 'reload schema';
