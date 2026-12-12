-- Weekly shared chore co-op board. TEST first: njqwwimzrsunheehnnnt.
-- Do not apply to production (ugcvhmrriazbbymjxvch) without Connor's approval.
--
-- One board per active couple (companion_bonds row), one set of chores per week. The week runs
-- Monday 05:00 to the next Monday 05:00 in the couple's game-day time zone (America/Chicago unless
-- Connor's profile says otherwise), the same boundary as every other weekly thing in the app:
-- week = public.quest_week_start(public.quest_game_day(now(), tz)).
--
-- Either person can claim a chore, release their own claim, and mark it done. XP goes only to the person
-- who finished it, on their own ledger, and never to the partner:
--   Connor (the inviter)  -> public.xp_ledger through a completed 'Chore: ...' quest (home domain), the same
--                            path golf rounds use, so lifetime XP and levels pick it up. Fixed amount, no streak scaling.
--   Izzy (the companion)  -> public.companion_xp_ledger (reason 'chore' / 'chore_clear'), once per source_key.
-- Clearing the whole board pays each person who finished at least one chore a small personal bonus, once per
-- person per week (primary key on chore_week_bonuses). No XP is ever taken away: unfinished chores cost nothing,
-- a finished chore cannot be undone, and there is nothing random.
--
-- Tunable without a deploy (private schema, no client grants):
--   update private.chore_config set clear_bonus_xp = 20;
--   update private.chore_catalog set xp = 8 where key = 'mop_kitchen';
-- Chore XP is read live when a chore is finished; the board shows the same live value.
-- Board rows are generated lazily the first time anyone opens (or acts on) a new week, from the active catalog.
--
-- One shared object is widened: companion_xp_ledger_reason_check now also allows 'chore' and 'chore_clear'.
-- Reverse with supabase/rollbacks/20261211220000_chore_board_down.sql.

create schema if not exists private;

create table private.chore_config (
  id boolean primary key default true check (id),
  clear_bonus_xp integer not null default 15 check (clear_bonus_xp between 0 and 100),
  updated_at timestamptz not null default pg_catalog.now()
);
insert into private.chore_config default values;
alter table private.chore_config enable row level security;
revoke all on private.chore_config from public, anon, authenticated, service_role;
comment on table private.chore_config is
  'Tunable chore board settings. clear_bonus_xp is paid once per person per week when the whole board is cleared (0 turns it off).';

create table private.chore_catalog (
  key text primary key check (key ~ '^[a-z0-9_]{2,40}$'),
  name text not null check (char_length(btrim(name)) between 1 and 80),
  area text not null check (char_length(btrim(area)) between 1 and 40),
  times_per_week smallint not null default 1 check (times_per_week between 1 and 7),
  xp integer not null check (xp between 1 and 50),
  sort smallint not null default 100,
  active boolean not null default true
);
alter table private.chore_catalog enable row level security;
revoke all on private.chore_catalog from public, anon, authenticated, service_role;
comment on table private.chore_catalog is
  'Default weekly chores for every couple. times_per_week = how many board slots the chore gets each week. xp is paid to whoever finishes a slot.';

insert into private.chore_catalog (key, name, area, times_per_week, xp, sort) values
  ('dishes_counters',  'Dishes and wipe the counters',       'Kitchen',      3, 5,  10),
  ('trash_recycling',  'Trash and recycling out',            'Kitchen',      2, 4,  20),
  ('clear_island',     'Clear the island (mail, boxes)',     'Kitchen',      1, 4,  30),
  ('stove_microwave',  'Wipe stove and microwave',           'Kitchen',      1, 6,  40),
  ('mop_kitchen',      'Sweep and mop the kitchen floor',    'Kitchen',      1, 8,  50),
  ('bath_sinks',       'Wipe both sinks and counter',        'Master bath',  1, 5,  60),
  ('bath_toilet',      'Scrub toilet and shower',            'Master bath',  1, 10, 70),
  ('bath_towels',      'Fresh towels and bath mat',          'Master bath',  1, 4,  80),
  ('bed_sheets',       'Change the sheets',                  'Bedroom',      1, 8,  90),
  ('bed_vacuum',       'Vacuum the bedroom carpet',          'Bedroom',      1, 8,  100),
  ('living_tidy',      'Tidy blankets and cushions',         'Living room',  2, 3,  110),
  ('living_floors',    'Vacuum or mop the hardwood',         'Living room',  1, 8,  120),
  ('laundry_load',     'A full load: wash, dry, fold, put away', 'Laundry',  2, 8,  130),
  ('entry_reset',      'Reset the entry: shoes and bags',    'Entry',        1, 3,  140),
  ('dust_surfaces',    'Dust the surfaces',                  'Whole home',   1, 5,  150),
  ('weekly_reset',     '10-minute tidy together',            'Whole home',   1, 4,  160);

create table public.chore_items (
  id uuid primary key default gen_random_uuid(),
  bond_id uuid not null references public.companion_bonds(id) on delete cascade,
  week_start date not null,
  chore_key text not null,
  slot smallint not null check (slot between 1 and 7),
  slots smallint not null check (slots between 1 and 7),
  name text not null,
  area text not null,
  sort smallint not null default 100,
  xp_snapshot integer not null check (xp_snapshot >= 1),
  claimed_by uuid references auth.users(id) on delete set null,
  claimed_at timestamptz,
  done_by uuid references auth.users(id) on delete set null,
  done_at timestamptz,
  xp_awarded integer check (xp_awarded is null or xp_awarded >= 1),
  quest_id uuid references public.quests(id) on delete set null,
  instance_id uuid,
  ledger_id uuid,
  created_at timestamptz not null default pg_catalog.now(),
  unique (bond_id, week_start, chore_key, slot),
  constraint chore_items_done_shape check ((done_at is null) = (done_by is null)),
  constraint chore_items_week_is_monday check (pg_catalog.date_part('isodow', week_start) = 1)
);
create index chore_items_board_idx on public.chore_items (bond_id, week_start);

create table public.chore_week_bonuses (
  bond_id uuid not null references public.companion_bonds(id) on delete cascade,
  week_start date not null,
  user_id uuid not null references auth.users(id) on delete cascade,
  xp_awarded integer not null check (xp_awarded >= 1),
  quest_id uuid references public.quests(id) on delete set null,
  ledger_id uuid,
  awarded_at timestamptz not null default pg_catalog.now(),
  primary key (bond_id, week_start, user_id)
);

alter table public.chore_items enable row level security;
alter table public.chore_items force row level security;
alter table public.chore_week_bonuses enable row level security;
alter table public.chore_week_bonuses force row level security;
revoke all on public.chore_items, public.chore_week_bonuses from public, anon, authenticated;
grant select on public.chore_items to authenticated;
grant select on public.chore_week_bonuses to authenticated;

-- Only the two people on an active couple can read their board. Writes happen only in the RPCs below.
create policy chore_items_couple_read on public.chore_items
  for select to authenticated using (
    exists (
      select 1 from public.companion_bonds b
      where b.id = chore_items.bond_id and b.status = 'active'
        and (select auth.uid()) in (b.inviter_id, b.companion_id)
    )
  );
-- A bonus row is personal: each person sees only their own.
create policy chore_week_bonuses_own_read on public.chore_week_bonuses
  for select to authenticated using ((select auth.uid()) = user_id);

comment on table public.chore_items is
  'One row per chore slot per couple per week (Monday 05:00 to Monday 05:00). Claim and done state. Couple-read only; writes via RPC.';
comment on table public.chore_week_bonuses is
  'Board-cleared bonus, one row per person per week. The primary key is what makes it pay once.';

alter table public.companion_xp_ledger drop constraint companion_xp_ledger_reason_check;
alter table public.companion_xp_ledger add constraint companion_xp_ledger_reason_check
  check (reason in ('couple_quest', 'chore', 'chore_clear'));

-- Create this week's rows from the active catalog. Only when the couple has none yet this week, so tuning
-- the catalog never changes a board that already exists.
create function private.chore_ensure_week(p_bond uuid, p_week date) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('chore-board:' || p_bond::text || ':' || p_week::text, 0));
  if exists (select 1 from public.chore_items where bond_id = p_bond and week_start = p_week) then return; end if;
  insert into public.chore_items (bond_id, week_start, chore_key, slot, slots, name, area, sort, xp_snapshot)
  select p_bond, p_week, c.key, s.n, c.times_per_week, c.name, c.area, c.sort, c.xp
  from private.chore_catalog c
  cross join lateral pg_catalog.generate_series(1, c.times_per_week) as s(n)
  where c.active
  on conflict do nothing;
end $$;
revoke all on function private.chore_ensure_week(uuid, date) from public, anon, authenticated, service_role;

-- Pay one person. Connor goes through a completed quest on xp_ledger; Izzy goes to companion_xp_ledger.
-- Returns the ids written, or null ids when the source key was already paid (so it can never pay twice).
create function private.chore_pay(p_bond public.companion_bonds, p_user uuid, p_title text, p_area text,
  p_xp integer, p_day date, p_reason text, p_source_key text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_quest uuid; v_instance uuid; v_ledger uuid;
begin
  if p_xp is null or p_xp < 1 then return pg_catalog.jsonb_build_object('paid', false); end if;
  if p_user = p_bond.inviter_id then
    insert into public.quests (owner_id, title, domain, cadence, scheduled_for, quest_type, description)
    values (p_user, pg_catalog.left(p_title, 120), 'home', 'once', p_day, 'scheduled', pg_catalog.left('Chore board: ' || p_area, 200))
    returning id into v_quest;
    insert into public.quest_instances (owner_id, quest_id, due_date, status, completed_at)
    values (p_user, v_quest, p_day, 'completed', pg_catalog.now()) returning id into v_instance;
    insert into public.xp_ledger (owner_id, instance_id, amount, base_amount, streak_fire, first_of_day)
    values (p_user, v_instance, p_xp, p_xp, 0, false) on conflict (instance_id) do nothing returning id into v_ledger;
    if v_ledger is null then raise exception 'Chore XP was not recorded'; end if;
    insert into public.quest_events (owner_id, instance_id, event_type) values (p_user, v_instance, 'completed');
  else
    insert into public.companion_xp_ledger (owner_id, bond_id, amount, source_key, reason)
    values (p_user, p_bond.id, p_xp, p_source_key, p_reason)
    on conflict (source_key) do nothing returning id into v_ledger;
    if v_ledger is null then return pg_catalog.jsonb_build_object('paid', false); end if;
  end if;
  return pg_catalog.jsonb_build_object('paid', true, 'xp', p_xp, 'quest_id', v_quest, 'instance_id', v_instance, 'ledger_id', v_ledger);
end $$;
revoke all on function private.chore_pay(public.companion_bonds, uuid, text, text, integer, date, text, text)
  from public, anon, authenticated, service_role;

create function public.chore_board() returns jsonb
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
end $$;

create function public.chore_claim(p_item uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  u uuid := auth.uid(); b public.companion_bonds%rowtype; it public.chore_items%rowtype;
  v_tz text; v_week date;
begin
  if u is null then raise exception 'Sign-in required' using errcode = '28000'; end if;
  b := public._couple_active_bond();
  v_tz := public.quest_timezone(b.inviter_id);
  v_week := public.quest_week_start(public.quest_game_day(pg_catalog.now(), v_tz));
  select * into it from public.chore_items where id = p_item and bond_id = b.id for update;
  if not found then raise exception 'Chore not found' using errcode = 'P0002'; end if;
  if it.week_start <> v_week then raise exception 'That board has reset' using errcode = '22023'; end if;
  if it.done_at is not null then return pg_catalog.jsonb_build_object('ok', true, 'already', true); end if;
  if it.claimed_by is not null and it.claimed_by <> u then
    raise exception 'Your partner already claimed this one' using errcode = '42501';
  end if;
  update public.chore_items set claimed_by = u, claimed_at = coalesce(claimed_at, pg_catalog.now()) where id = it.id;
  return pg_catalog.jsonb_build_object('ok', true, 'already', coalesce(it.claimed_by = u, false));
end $$;

create function public.chore_release(p_item uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  u uuid := auth.uid(); b public.companion_bonds%rowtype; it public.chore_items%rowtype;
begin
  if u is null then raise exception 'Sign-in required' using errcode = '28000'; end if;
  b := public._couple_active_bond();
  select * into it from public.chore_items where id = p_item and bond_id = b.id for update;
  if not found then raise exception 'Chore not found' using errcode = 'P0002'; end if;
  if it.done_at is not null or it.claimed_by is distinct from u then
    return pg_catalog.jsonb_build_object('ok', true, 'already', true);
  end if;
  update public.chore_items set claimed_by = null, claimed_at = null where id = it.id;
  return pg_catalog.jsonb_build_object('ok', true, 'already', false);
end $$;

create function public.chore_complete(p_item uuid) returns jsonb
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
end $$;

revoke all on function public.chore_board() from public, anon;
revoke all on function public.chore_claim(uuid) from public, anon;
revoke all on function public.chore_release(uuid) from public, anon;
revoke all on function public.chore_complete(uuid) from public, anon;
grant execute on function public.chore_board() to authenticated;
grant execute on function public.chore_claim(uuid) to authenticated;
grant execute on function public.chore_release(uuid) to authenticated;
grant execute on function public.chore_complete(uuid) to authenticated;

notify pgrst, 'reload schema';
