-- Chore board round 2: room map, bonuses, co-op streak display, thank-you hearts, same-day undo.
-- TEST first: njqwwimzrsunheehnnnt. Do not apply to production (ugcvhmrriazbbymjxvch) without Connor's approval.
-- Builds on 20261211220000_chore_board.sql. Additive: new columns on private.chore_config, two new tables, a few new
-- functions, two function bodies replaced (chore_board, chore_complete), and one shared check widened
-- (companion_xp_ledger_reason_check also allows 'chore_room' and 'chore_tag').
--
-- Rules kept: XP only goes to the person who earned it, on their own ledger (Connor: xp_ledger through a completed
-- home quest; Izzy: companion_xp_ledger). No shared XP, levels, streaks or rewards. No negative XP, nothing random.
-- The co-op streak is display only: it is computed on read from the board rows and never pays anything.
--
-- Tunable (private.chore_config, no deploy):
--   clear_bonus_xp (round 1, board cleared)   room_clear_xp (default 3, each helper, once per room per week)
--   tag_team_xp (default 2, each, once per game day when both finished a chore that day)
--   undo_window_days (default 0 = undo only on the game day you tapped Done; max 3)
--
-- EVENT LOG (stable contract for features that hook into chores, such as the home-token work):
--   public.chore_events  one row per XP-paying moment, owner-read only (user_id = the person who earned it)
--     kind        'chore_done' | 'room_clear' | 'tag_team' | 'board_clear'
--     user_id     who earned it    bond_id, week_start (Monday), game_day (5 AM Chicago day)
--     area        room name for chore_done and room_clear    item_id  the chore (chore_done only)
--     trigger_item_id  the chore whose Done caused a bonus    xp_awarded  paid XP (>= 1)
--     reversed_at null while it stands; set when the person undoes the chore that caused it
--   Insert is the "earned" signal; setting reversed_at is the "taken back" signal. Rows are never deleted.
--   Writers: public.chore_complete(uuid) and public.chore_undo(uuid) only.
-- Reverse with supabase/rollbacks/20261211223000_chore_board_round2_down.sql.

alter table private.chore_config
  add column room_clear_xp integer not null default 3 check (room_clear_xp between 0 and 50),
  add column tag_team_xp integer not null default 2 check (tag_team_xp between 0 and 50),
  add column undo_window_days integer not null default 0 check (undo_window_days between 0 and 3);

create table public.chore_events (
  id uuid primary key default gen_random_uuid(),
  bond_id uuid not null references public.companion_bonds(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  kind text not null check (kind in ('chore_done', 'room_clear', 'tag_team', 'board_clear')),
  week_start date not null check (pg_catalog.date_part('isodow', week_start) = 1),
  game_day date not null,
  area text,
  item_id uuid,
  trigger_item_id uuid,
  xp_awarded integer not null check (xp_awarded >= 1),
  quest_id uuid references public.quests(id) on delete set null,
  ledger_id uuid,
  created_at timestamptz not null default pg_catalog.now(),
  reversed_at timestamptz,
  constraint chore_events_shape check (
    (kind = 'chore_done' and item_id is not null and area is not null)
    or (kind = 'room_clear' and area is not null)
    or kind in ('tag_team', 'board_clear'))
);
create unique index chore_events_done_once on public.chore_events (item_id) where kind = 'chore_done' and reversed_at is null;
create unique index chore_events_room_once on public.chore_events (bond_id, week_start, area, user_id) where kind = 'room_clear' and reversed_at is null;
create unique index chore_events_tag_once on public.chore_events (bond_id, game_day, user_id) where kind = 'tag_team' and reversed_at is null;
create unique index chore_events_board_once on public.chore_events (bond_id, week_start, user_id) where kind = 'board_clear' and reversed_at is null;
create index chore_events_user_idx on public.chore_events (user_id, created_at desc);
alter table public.chore_events enable row level security;
alter table public.chore_events force row level security;
revoke all on public.chore_events from public, anon, authenticated;
grant select on public.chore_events to authenticated;
create policy chore_events_own_read on public.chore_events
  for select to authenticated using ((select auth.uid()) = user_id);
comment on table public.chore_events is
  'Insert-only log of every XP-paying chore moment (chore_done, room_clear, tag_team, board_clear). reversed_at marks an undo. Owner-read; written only by chore_complete / chore_undo.';

create table public.chore_thanks (
  item_id uuid not null references public.chore_items(id) on delete cascade,
  bond_id uuid not null references public.companion_bonds(id) on delete cascade,
  from_user uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default pg_catalog.now(),
  primary key (item_id, from_user)
);
alter table public.chore_thanks enable row level security;
alter table public.chore_thanks force row level security;
revoke all on public.chore_thanks from public, anon, authenticated;
grant select on public.chore_thanks to authenticated;
create policy chore_thanks_couple_read on public.chore_thanks
  for select to authenticated using (
    exists (select 1 from public.companion_bonds b
            where b.id = chore_thanks.bond_id and b.status = 'active'
              and (select auth.uid()) in (b.inviter_id, b.companion_id)));
comment on table public.chore_thanks is 'A thank-you heart on a partner''s finished chore. Pays no XP.';

alter table public.companion_xp_ledger drop constraint companion_xp_ledger_reason_check;
alter table public.companion_xp_ledger add constraint companion_xp_ledger_reason_check
  check (reason in ('couple_quest', 'chore', 'chore_clear', 'chore_room', 'chore_tag'));

-- Pay one bonus (room_clear, tag_team or board_clear) to one person, at most once while an unreversed event stands.
-- Returns the XP paid, or 0 when it was already paid, switched off, or not payable.
create function private.chore_bonus(p_bond public.companion_bonds, p_user uuid, p_kind text, p_week date, p_day date,
  p_area text, p_xp integer, p_trigger uuid, p_title text) returns integer
language plpgsql security definer set search_path = '' as $$
declare v_id uuid := gen_random_uuid(); v_pay jsonb; v_reason text;
begin
  if p_xp is null or p_xp < 1 then return 0; end if;
  if p_kind = 'room_clear' then
    if exists (select 1 from public.chore_events e where e.bond_id = p_bond.id and e.week_start = p_week and e.area = p_area
               and e.user_id = p_user and e.kind = 'room_clear' and e.reversed_at is null) then return 0; end if;
    v_reason := 'chore_room';
  elsif p_kind = 'tag_team' then
    if exists (select 1 from public.chore_events e where e.bond_id = p_bond.id and e.game_day = p_day
               and e.user_id = p_user and e.kind = 'tag_team' and e.reversed_at is null) then return 0; end if;
    v_reason := 'chore_tag';
  elsif p_kind = 'board_clear' then
    if exists (select 1 from public.chore_events e where e.bond_id = p_bond.id and e.week_start = p_week
               and e.user_id = p_user and e.kind = 'board_clear' and e.reversed_at is null)
       or exists (select 1 from public.chore_week_bonuses w where w.bond_id = p_bond.id and w.week_start = p_week and w.user_id = p_user)
    then return 0; end if;
    v_reason := 'chore_clear';
  else
    raise exception 'Unknown chore bonus' using errcode = '22023';
  end if;
  v_pay := private.chore_pay(p_bond, p_user, p_title, coalesce(p_area, 'Together'), p_xp, p_day, v_reason, 'chore-evt:' || v_id::text);
  if coalesce((v_pay->>'paid')::boolean, false) is not true then return 0; end if;
  insert into public.chore_events (id, bond_id, user_id, kind, week_start, game_day, area, trigger_item_id, xp_awarded, quest_id, ledger_id)
  values (v_id, p_bond.id, p_user, p_kind, p_week, p_day, p_area, p_trigger, p_xp, (v_pay->>'quest_id')::uuid, (v_pay->>'ledger_id')::uuid);
  if p_kind = 'board_clear' then
    insert into public.chore_week_bonuses (bond_id, week_start, user_id, xp_awarded, quest_id, ledger_id)
    values (p_bond.id, p_week, p_user, p_xp, (v_pay->>'quest_id')::uuid, (v_pay->>'ledger_id')::uuid)
    on conflict do nothing;
  end if;
  return p_xp;
end $$;
revoke all on function private.chore_bonus(public.companion_bonds, uuid, text, date, date, text, integer, uuid, text)
  from public, anon, authenticated, service_role;

create or replace function public.chore_complete(p_item uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  u uuid := auth.uid(); b public.companion_bonds%rowtype; it public.chore_items%rowtype;
  v_tz text; v_day date; v_week date;
  v_cfg private.chore_config%rowtype;
  v_xp integer; v_pay jsonb; v_remaining integer; v_partner uuid; v_person uuid; v_paid integer;
  v_my_board integer := 0; v_my_room integer := 0; v_my_tag integer := 0; v_tag boolean := false;
  v_room text; v_cleared boolean := false;
begin
  if u is null then raise exception 'Sign-in required' using errcode = '28000'; end if;
  b := public._couple_active_bond();
  v_tz := public.quest_timezone(b.inviter_id);
  v_day := public.quest_game_day(pg_catalog.now(), v_tz);
  v_week := public.quest_week_start(v_day);
  v_partner := case when u = b.inviter_id then b.companion_id else b.inviter_id end;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('chore-board:' || b.id::text || ':' || v_week::text, 0));
  select * into it from public.chore_items where id = p_item and bond_id = b.id for update;
  if not found then raise exception 'Chore not found' using errcode = 'P0002'; end if;
  if it.week_start <> v_week then raise exception 'That board has reset' using errcode = '22023'; end if;
  if it.done_at is not null then
    return pg_catalog.jsonb_build_object('ok', true, 'already', true, 'xp_awarded', 0, 'bonus_xp', 0, 'room_xp', 0,
      'tag_xp', 0, 'room_cleared', null, 'tag_team', false, 'cleared', false);
  end if;
  if it.claimed_by is not null and it.claimed_by <> u then
    raise exception 'Your partner already claimed this one' using errcode = '42501';
  end if;
  select * into v_cfg from private.chore_config where id;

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
  insert into public.chore_events (bond_id, user_id, kind, week_start, game_day, area, item_id, xp_awarded, quest_id, ledger_id)
  values (b.id, u, 'chore_done', v_week, v_day, it.area, it.id, v_xp, (v_pay->>'quest_id')::uuid, (v_pay->>'ledger_id')::uuid);

  -- Tag team: both of you finished a chore on this game day. Each gets it once per day.
  if v_cfg.tag_team_xp >= 1 and exists (
      select 1 from public.chore_events e where e.bond_id = b.id and e.kind = 'chore_done'
        and e.game_day = v_day and e.user_id = v_partner and e.reversed_at is null) then
    v_my_tag := private.chore_bonus(b, u, 'tag_team', v_week, v_day, null, v_cfg.tag_team_xp, it.id, 'Tag team');
    v_paid := private.chore_bonus(b, v_partner, 'tag_team', v_week, v_day, null, v_cfg.tag_team_xp, it.id, 'Tag team');
    v_tag := v_my_tag > 0 or v_paid > 0;
  end if;

  -- Room cleared: every chore in this room is done. Each person who did one gets it once per room per week.
  if v_cfg.room_clear_xp >= 1 and not exists (
      select 1 from public.chore_items i where i.bond_id = b.id and i.week_start = v_week and i.area = it.area and i.done_at is null) then
    for v_person in
      select distinct i.done_by from public.chore_items i
      where i.bond_id = b.id and i.week_start = v_week and i.area = it.area and i.done_by is not null
    loop
      v_paid := private.chore_bonus(b, v_person, 'room_clear', v_week, v_day, it.area, v_cfg.room_clear_xp, it.id, 'Room cleared: ' || it.area);
      if v_paid > 0 then v_room := it.area; end if;
      if v_person = u then v_my_room := v_paid; end if;
    end loop;
  end if;

  -- Whole board cleared.
  select count(*) into v_remaining from public.chore_items where bond_id = b.id and week_start = v_week and done_at is null;
  if v_remaining = 0 then
    v_cleared := true;
    if v_cfg.clear_bonus_xp >= 1 then
      for v_person in
        select distinct i.done_by from public.chore_items i
        where i.bond_id = b.id and i.week_start = v_week and i.done_by is not null
      loop
        v_paid := private.chore_bonus(b, v_person, 'board_clear', v_week, v_day, null, v_cfg.clear_bonus_xp, it.id, 'Chore board cleared');
        if v_person = u then v_my_board := v_paid; end if;
      end loop;
    end if;
  end if;
  return pg_catalog.jsonb_build_object('ok', true, 'already', false, 'xp_awarded', v_xp, 'bonus_xp', v_my_board,
    'room_xp', v_my_room, 'tag_xp', v_my_tag, 'room_cleared', v_room, 'tag_team', v_tag, 'cleared', v_cleared);
end $$;

-- Undo your own Done on the same game day. Takes back only what this chore paid you: the chore XP and any bonus
-- it triggered for you. Your partner's ledger and your other chores are never touched.
create function public.chore_undo(p_item uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  u uuid := auth.uid(); b public.companion_bonds%rowtype; it public.chore_items%rowtype;
  v_tz text; v_day date; v_week date; v_cfg private.chore_config%rowtype;
  e public.chore_events%rowtype; v_back integer := 0; v_had_done boolean := false;
begin
  if u is null then raise exception 'Sign-in required' using errcode = '28000'; end if;
  b := public._couple_active_bond();
  v_tz := public.quest_timezone(b.inviter_id);
  v_day := public.quest_game_day(pg_catalog.now(), v_tz);
  v_week := public.quest_week_start(v_day);
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('chore-board:' || b.id::text || ':' || v_week::text, 0));
  select * into it from public.chore_items where id = p_item and bond_id = b.id for update;
  if not found then raise exception 'Chore not found' using errcode = 'P0002'; end if;
  if it.week_start <> v_week then raise exception 'That board has reset' using errcode = '22023'; end if;
  if it.done_at is null then
    return pg_catalog.jsonb_build_object('ok', true, 'already', true, 'xp_reversed', 0);
  end if;
  if it.done_by is distinct from u then
    raise exception 'Only the person who finished it can undo it' using errcode = '42501';
  end if;
  select * into v_cfg from private.chore_config where id;
  if v_day - public.quest_game_day(it.done_at, v_tz) > v_cfg.undo_window_days then
    raise exception 'It is too late to undo that one' using errcode = '22023';
  end if;

  for e in
    select * from public.chore_events x
    where x.user_id = u and x.reversed_at is null and (x.item_id = it.id or x.trigger_item_id = it.id)
    order by x.created_at desc
  loop
    if u = b.inviter_id then
      delete from public.quests where id = e.quest_id and owner_id = u;
    else
      delete from public.companion_xp_ledger where id = e.ledger_id and owner_id = u;
    end if;
    update public.chore_events set reversed_at = pg_catalog.now() where id = e.id;
    if e.kind = 'board_clear' then
      delete from public.chore_week_bonuses where bond_id = b.id and week_start = e.week_start and user_id = u;
    end if;
    if e.kind = 'chore_done' then v_had_done := true; end if;
    v_back := v_back + e.xp_awarded;
  end loop;
  if not v_had_done then
    -- A chore finished before the event log existed: reverse it from the chore row.
    if u = b.inviter_id then delete from public.quests where id = it.quest_id and owner_id = u;
    else delete from public.companion_xp_ledger where id = it.ledger_id and owner_id = u; end if;
    v_back := v_back + coalesce(it.xp_awarded, 0);
  end if;
  delete from public.chore_thanks where item_id = it.id;
  update public.chore_items set done_by = null, done_at = null, xp_awarded = null,
    quest_id = null, instance_id = null, ledger_id = null, claimed_by = u
  where id = it.id;
  return pg_catalog.jsonb_build_object('ok', true, 'already', false, 'xp_reversed', v_back);
end $$;

-- A thank-you heart on your partner's finished chore. No XP. Tap again to take it back.
create function public.chore_thank(p_item uuid, p_on boolean default true) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  u uuid := auth.uid(); b public.companion_bonds%rowtype; it public.chore_items%rowtype; v_week date;
begin
  if u is null then raise exception 'Sign-in required' using errcode = '28000'; end if;
  b := public._couple_active_bond();
  v_week := public.quest_week_start(public.quest_game_day(pg_catalog.now(), public.quest_timezone(b.inviter_id)));
  select * into it from public.chore_items where id = p_item and bond_id = b.id;
  if not found then raise exception 'Chore not found' using errcode = 'P0002'; end if;
  if it.week_start <> v_week then raise exception 'That board has reset' using errcode = '22023'; end if;
  if it.done_at is null or it.done_by = u then
    raise exception 'You can thank your partner for a finished chore' using errcode = '22023';
  end if;
  if coalesce(p_on, true) then
    insert into public.chore_thanks (item_id, bond_id, from_user) values (it.id, b.id, u) on conflict do nothing;
  else
    delete from public.chore_thanks where item_id = it.id and from_user = u;
  end if;
  return pg_catalog.jsonb_build_object('ok', true, 'thanked', coalesce(p_on, true));
end $$;

create or replace function public.chore_board() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  u uuid := auth.uid();
  b public.companion_bonds%rowtype;
  v_tz text; v_day date; v_week date;
  v_cfg private.chore_config%rowtype;
  v_partner uuid;
  v_items jsonb; v_total integer; v_done integer; v_mine integer; v_theirs integer;
  v_my_xp integer; v_bonus integer; v_extra integer;
  v_streak integer := 0; v_cursor date; v_this_cleared boolean;
  v_last_my integer; v_last_theirs integer; v_last_total integer; v_last_cleared boolean;
begin
  if u is null then raise exception 'Sign-in required' using errcode = '28000'; end if;
  b := public._couple_active_bond();
  v_partner := case when u = b.inviter_id then b.companion_id else b.inviter_id end;
  v_tz := public.quest_timezone(b.inviter_id);
  v_day := public.quest_game_day(pg_catalog.now(), v_tz);
  v_week := public.quest_week_start(v_day);
  perform private.chore_ensure_week(b.id, v_week);
  select * into v_cfg from private.chore_config where id;

  select coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
      'id', i.id, 'key', i.chore_key, 'slot', i.slot, 'slots', i.slots, 'name', i.name, 'area', i.area,
      'xp', coalesce(c.xp, i.xp_snapshot), 'claimed_by', i.claimed_by, 'done_by', i.done_by, 'done_at', i.done_at,
      'thanked_by_me', exists (select 1 from public.chore_thanks t where t.item_id = i.id and t.from_user = u),
      'thanked_me', exists (select 1 from public.chore_thanks t where t.item_id = i.id and t.from_user <> u),
      'can_undo', (i.done_by = u and i.done_at is not null
        and (v_day - public.quest_game_day(i.done_at, v_tz)) <= v_cfg.undo_window_days))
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
  select coalesce(sum(xp_awarded), 0) into v_extra from public.chore_events
    where bond_id = b.id and week_start = v_week and user_id = u and reversed_at is null and kind in ('room_clear', 'tag_team');

  -- Co-op streak (display only): consecutive cleared weeks. The live week counts once it is cleared and
  -- never breaks the streak while it is still open.
  v_this_cleared := v_total > 0 and v_done = v_total;
  v_cursor := v_week - 7;
  if v_this_cleared then v_streak := 1; end if;
  loop
    exit when not exists (select 1 from public.chore_items where bond_id = b.id and week_start = v_cursor)
      or exists (select 1 from public.chore_items where bond_id = b.id and week_start = v_cursor and done_at is null);
    v_streak := v_streak + 1;
    v_cursor := v_cursor - 7;
  end loop;

  select count(*), count(*) filter (where done_by = u), count(*) filter (where done_by is not null and done_by <> u),
         count(*) > 0 and count(*) filter (where done_at is null) = 0
    into v_last_total, v_last_my, v_last_theirs, v_last_cleared
    from public.chore_items where bond_id = b.id and week_start = v_week - 7;

  return pg_catalog.jsonb_build_object(
    'me', u,
    'role', case when b.inviter_id = u then 'adventurer' else 'companion' end,
    'week_start', v_week,
    'resets_at', (((v_week + 7)::timestamp + interval '5 hours') at time zone v_tz),
    'time_zone', v_tz,
    'items', v_items, 'total', v_total, 'done', v_done,
    'my_done', v_mine, 'partner_done', v_theirs,
    'my_xp', v_my_xp + v_bonus + v_extra, 'my_bonus_xp', v_bonus,
    'cleared', v_this_cleared,
    'clear_bonus_xp', v_cfg.clear_bonus_xp,
    'room_clear_xp', v_cfg.room_clear_xp,
    'tag_team_xp', v_cfg.tag_team_xp,
    'streak', pg_catalog.jsonb_build_object('weeks', v_streak, 'this_week_cleared', v_this_cleared),
    'tag_team', pg_catalog.jsonb_build_object(
      'me_today', exists (select 1 from public.chore_events e where e.bond_id = b.id and e.kind = 'chore_done'
        and e.game_day = v_day and e.user_id = u and e.reversed_at is null),
      'partner_today', exists (select 1 from public.chore_events e where e.bond_id = b.id and e.kind = 'chore_done'
        and e.game_day = v_day and e.user_id = v_partner and e.reversed_at is null),
      'paid_me', exists (select 1 from public.chore_events e where e.bond_id = b.id and e.kind = 'tag_team'
        and e.game_day = v_day and e.user_id = u and e.reversed_at is null)),
    'last_week', pg_catalog.jsonb_build_object('total', coalesce(v_last_total, 0), 'my_done', coalesce(v_last_my, 0),
      'partner_done', coalesce(v_last_theirs, 0), 'cleared', coalesce(v_last_cleared, false)));
end $$;

revoke all on function public.chore_undo(uuid) from public, anon;
revoke all on function public.chore_thank(uuid, boolean) from public, anon;
grant execute on function public.chore_undo(uuid) to authenticated;
grant execute on function public.chore_thank(uuid, boolean) to authenticated;
notify pgrst, 'reload schema';
