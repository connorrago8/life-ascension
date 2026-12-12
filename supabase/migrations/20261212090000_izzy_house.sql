-- Izzy's House: a dollhouse only the companion decorates. TEST first: njqwwimzrsunheehnnnt.
-- Do not apply to production (ugcvhmrriazbbymjxvch) without Connor's approval.
--
-- Home tokens are the companion's own currency (public.house_token_ledger). Only the companion of an active couple
-- earns them, only from chores she finishes herself on the weekly chore board, plus a bonus when a room's chores or
-- the whole board are cleared and she did at least one of them. The adventurer earns nothing here and nothing is pooled.
-- Earning is hooked to public.chore_items with an AFTER UPDATE trigger, so it follows any finish or undo path
-- (chore_complete today, the round-2 undo later) without changing those functions.
-- Undo: a finished chore that becomes unfinished takes its tokens back, but only what is still unspent, so the
-- balance can never go below zero. Re-finishing gives back only what was actually taken (no farming loop).
-- Nothing is random: fixed prices, fixed unlock levels.
--
-- Tunable without a deploy (private schema, no client grants):
--   update private.house_config set tokens_per_chore = 3, room_clear_bonus = 6, board_clear_bonus = 12;
--   update private.house_catalog set price = 4, unlock_level = 2 where key = 'plant_monstera';
--   update private.house_sets set unlock_level = 4 where key = 'green';
--   update private.house_area_rooms set room = 'living' where area = 'Whole home';
-- Reverse with supabase/rollbacks/20261212090000_izzy_house_down.sql.

create schema if not exists private;

create table private.house_config (
  id boolean primary key default true check (id),
  tokens_per_chore integer not null default 2 check (tokens_per_chore between 0 and 50),
  room_clear_bonus integer not null default 4 check (room_clear_bonus between 0 and 100),
  board_clear_bonus integer not null default 10 check (board_clear_bonus between 0 and 200),
  chores_per_room_discount integer not null default 3 check (chores_per_room_discount between 1 and 50),
  max_room_discount integer not null default 4 check (max_room_discount between 0 and 20),
  grid_cols integer not null default 6 check (grid_cols between 3 and 10),
  grid_rows integer not null default 6 check (grid_rows between 3 and 10),
  updated_at timestamptz not null default pg_catalog.now()
);
insert into private.house_config default values;
alter table private.house_config enable row level security;
revoke all on private.house_config from public, anon, authenticated, service_role;
comment on table private.house_config is
  'Izzy''s House tuning. Tokens per chore she finishes, room / board clear bonuses, how fast room chores unlock that room''s items (every chores_per_room_discount chores lowers unlock levels by 1, up to max_room_discount), and grid size. Row 0 of the grid is the back wall.';

create table private.house_area_rooms (
  area text primary key,
  room text check (room is null or room in ('kitchen','bathroom','bedroom','living','laundry','entry'))
);
insert into private.house_area_rooms (area, room) values
  ('Kitchen','kitchen'), ('Master bath','bathroom'), ('Bedroom','bedroom'), ('Living room','living'),
  ('Laundry','laundry'), ('Entry','entry'), ('Whole home', null);
alter table private.house_area_rooms enable row level security;
revoke all on private.house_area_rooms from public, anon, authenticated, service_role;

create table private.house_sets (
  key text primary key check (key ~ '^[a-z0-9_]{2,30}$'),
  name text not null,
  unlock_level integer not null check (unlock_level between 1 and 200),
  sort smallint not null default 100
);
insert into private.house_sets (key, name, unlock_level, sort) values
  ('cozy', 'Cozy starter', 1, 10), ('green', 'Plants and decor', 3, 20), ('comfy', 'Comfy upgrade', 5, 30),
  ('chic', 'Chic', 8, 40), ('dreamy', 'Dreamy', 12, 50), ('sparkle', 'Sparkle', 16, 60);
alter table private.house_sets enable row level security;
revoke all on private.house_sets from public, anon, authenticated, service_role;

create table private.house_catalog (
  key text primary key check (key ~ '^[a-z0-9_]{2,40}$'),
  name text not null check (char_length(btrim(name)) between 1 and 60),
  set_key text not null references private.house_sets(key),
  kind text not null check (kind in ('furniture','decor','wallpaper','floor','light')),
  room text check (room is null or room in ('kitchen','bathroom','bedroom','living','laundry','entry')),
  layer text not null default 'floor' check (layer in ('floor','rug','wall')),
  w smallint not null default 1 check (w between 1 and 4),
  h smallint not null default 1 check (h between 1 and 4),
  price integer not null check (price between 0 and 500),
  unlock_level integer check (unlock_level is null or unlock_level between 1 and 200),
  sort smallint not null default 100,
  active boolean not null default true
);
comment on column private.house_catalog.unlock_level is 'Overrides the set''s level for this one item when not null.';
comment on column private.house_catalog.room is 'Room theme. Chores she finishes in this room unlock it sooner. Null = fits any room.';
alter table private.house_catalog enable row level security;
revoke all on private.house_catalog from public, anon, authenticated, service_role;

insert into private.house_catalog (key, name, set_key, kind, room, layer, w, h, price, sort) values
  -- Cozy starter (level 1)
  ('bed_simple','Simple bed','cozy','furniture','bedroom','floor',2,2,6,10),
  ('nightstand','Nightstand','cozy','furniture','bedroom','floor',1,1,2,11),
  ('sofa_small','Little sofa','cozy','furniture','living','floor',2,1,6,12),
  ('coffee_table','Coffee table','cozy','furniture','living','floor',1,1,3,13),
  ('kitchen_table','Kitchen table','cozy','furniture','kitchen','floor',2,1,4,14),
  ('stool','Stool','cozy','furniture','kitchen','floor',1,1,2,15),
  ('stove','Stove','cozy','furniture','kitchen','floor',1,1,4,16),
  ('fridge','Fridge','cozy','furniture','kitchen','floor',1,1,4,17),
  ('bathtub','Bathtub','cozy','furniture','bathroom','floor',2,1,6,18),
  ('sink','Sink','cozy','furniture','bathroom','floor',1,1,3,19),
  ('towel_rack','Towel rack','cozy','decor','bathroom','wall',1,1,2,20),
  ('washer','Washer','cozy','furniture','laundry','floor',1,1,4,21),
  ('dryer','Dryer','cozy','furniture','laundry','floor',1,1,4,22),
  ('shoe_rack','Shoe rack','cozy','furniture','entry','floor',1,1,2,23),
  ('coat_hooks','Coat hooks','cozy','decor','entry','wall',1,1,2,24),
  ('rug_round','Round rug','cozy','decor',null,'rug',2,2,3,25),
  ('lamp_floor','Floor lamp','cozy','decor',null,'floor',1,1,3,26),
  ('wall_cream','Cream wallpaper','cozy','wallpaper',null,'wall',1,1,3,27),
  ('wall_blush','Blush stripes','cozy','wallpaper',null,'wall',1,1,4,28),
  ('floor_oak','Oak floor','cozy','floor',null,'floor',1,1,3,29),
  ('floor_tile','Checker tile','cozy','floor',null,'floor',1,1,4,30),
  ('light_warm','Warm bulb','cozy','light',null,'wall',1,1,2,31),
  -- Plants and decor (level 3)
  ('plant_monstera','Monstera','green','decor',null,'floor',1,1,4,40),
  ('plant_hanging','Hanging pothos','green','decor',null,'wall',1,1,4,41),
  ('plant_succulents','Succulent trio','green','decor',null,'floor',1,1,3,42),
  ('herb_pots','Herb pots','green','decor','kitchen','wall',1,1,3,43),
  ('wall_art','Sunset print','green','decor',null,'wall',1,1,4,44),
  ('candles','Candle cluster','green','decor',null,'floor',1,1,3,45),
  ('laundry_basket','Folding table','green','furniture','laundry','floor',2,1,5,46),
  ('wall_sage','Sage wallpaper','green','wallpaper',null,'wall',1,1,5,47),
  -- Comfy (level 5)
  ('armchair','Armchair','comfy','furniture','living','floor',1,1,8,50),
  ('bookshelf','Bookshelf','comfy','furniture','living','floor',1,1,8,51),
  ('vanity','Vanity','comfy','furniture','bedroom','floor',2,1,10,52),
  ('clawfoot_tub','Clawfoot tub','comfy','furniture','bathroom','floor',2,1,12,53),
  ('bench_entry','Entry bench','comfy','furniture','entry','floor',2,1,8,54),
  ('wall_floral','Floral wallpaper','comfy','wallpaper',null,'wall',1,1,8,55),
  ('floor_herring','Herringbone floor','comfy','floor',null,'floor',1,1,8,56),
  ('light_fairy','Fairy lights','comfy','light',null,'wall',1,1,8,57),
  -- Chic (level 8)
  ('sofa_velvet','Velvet sofa','chic','furniture','living','floor',3,1,16,60),
  ('bed_canopy','Canopy bed','chic','furniture','bedroom','floor',2,2,18,61),
  ('island_marble','Marble island','chic','furniture','kitchen','floor',2,1,16,62),
  ('mirror_gold','Gold mirror','chic','decor',null,'wall',1,1,12,63),
  ('wall_damask','Damask wallpaper','chic','wallpaper',null,'wall',1,1,12,64),
  ('floor_marble','Marble floor','chic','floor',null,'floor',1,1,12,65),
  ('light_chandelier','Chandelier','chic','light',null,'wall',1,1,14,66),
  -- Dreamy (level 12)
  ('sofa_cloud','Cloud sofa','dreamy','furniture','living','floor',3,1,24,70),
  ('lamp_moon','Moon lamp','dreamy','decor',null,'floor',1,1,18,71),
  ('shelf_rainbow','Rainbow shelf','dreamy','decor',null,'wall',2,1,18,72),
  ('wall_starry','Starry wallpaper','dreamy','wallpaper',null,'wall',1,1,20,73),
  ('light_stars','Star ceiling','dreamy','light',null,'wall',1,1,20,74),
  -- Sparkle (level 16)
  ('bath_spa','Spa soaking tub','sparkle','furniture','bathroom','floor',2,2,30,80),
  ('piano','Little piano','sparkle','furniture','living','floor',2,1,30,81),
  ('wall_iridescent','Pearl wallpaper','sparkle','wallpaper',null,'wall',1,1,25,82),
  ('floor_pearl','Pearl floor','sparkle','floor',null,'floor',1,1,25,83);

-- Her ledger: positive = earned, negative = spent or taken back by an undo. Balance = sum, never below 0.
create table public.house_token_ledger (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  amount integer not null check (amount <> 0),
  reason text not null check (reason in ('chore','room_clear','board_clear','purchase','undo')),
  source_key text not null,
  label text,
  created_at timestamptz not null default pg_catalog.now()
);
create index house_token_ledger_owner_idx on public.house_token_ledger (owner_id, created_at desc);

-- What each earning source currently has credited (net) out of what it first paid (full).
create table public.house_awards (
  owner_id uuid not null references auth.users(id) on delete cascade,
  source_key text not null,
  reason text not null check (reason in ('chore','room_clear','board_clear')),
  full_amount integer not null check (full_amount >= 0),
  net_amount integer not null check (net_amount >= 0),
  active boolean not null default true,
  updated_at timestamptz not null default pg_catalog.now(),
  primary key (owner_id, source_key),
  check (net_amount <= full_amount)
);

create table public.house_items (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  item_key text not null,
  room text check (room is null or room in ('kitchen','bathroom','bedroom','living','laundry','entry')),
  x smallint check (x is null or x between 0 and 9),
  y smallint check (y is null or y between 0 and 9),
  rot smallint not null default 0 check (rot in (0, 90, 180, 270)),
  price_paid integer not null default 0 check (price_paid >= 0),
  created_at timestamptz not null default pg_catalog.now(),
  updated_at timestamptz not null default pg_catalog.now(),
  constraint house_items_placed_shape check ((room is null) = (x is null) and (x is null) = (y is null))
);
create index house_items_owner_idx on public.house_items (owner_id);

-- Finishes she owns (wallpaper, floor, light): bought once, used in any room.
create table public.house_finishes_owned (
  owner_id uuid not null references auth.users(id) on delete cascade,
  item_key text not null,
  price_paid integer not null default 0 check (price_paid >= 0),
  created_at timestamptz not null default pg_catalog.now(),
  primary key (owner_id, item_key)
);

create table public.house_rooms (
  owner_id uuid not null references auth.users(id) on delete cascade,
  room text not null check (room in ('kitchen','bathroom','bedroom','living','laundry','entry')),
  wallpaper text, floor text, light text,
  updated_at timestamptz not null default pg_catalog.now(),
  primary key (owner_id, room)
);

-- A heart on a room from the partner. One per room per game day. No XP, no tokens.
create table public.house_room_hearts (
  id uuid primary key default gen_random_uuid(),
  house_owner uuid not null references auth.users(id) on delete cascade,
  from_user uuid not null references auth.users(id) on delete cascade,
  room text not null check (room in ('kitchen','bathroom','bedroom','living','laundry','entry')),
  game_day date not null,
  created_at timestamptz not null default pg_catalog.now(),
  unique (house_owner, from_user, room, game_day),
  check (house_owner <> from_user)
);

alter table public.house_token_ledger enable row level security;
alter table public.house_token_ledger force row level security;
alter table public.house_awards enable row level security;
alter table public.house_awards force row level security;
alter table public.house_items enable row level security;
alter table public.house_items force row level security;
alter table public.house_finishes_owned enable row level security;
alter table public.house_finishes_owned force row level security;
alter table public.house_rooms enable row level security;
alter table public.house_rooms force row level security;
alter table public.house_room_hearts enable row level security;
alter table public.house_room_hearts force row level security;
revoke all on public.house_token_ledger, public.house_awards, public.house_items, public.house_finishes_owned,
  public.house_rooms, public.house_room_hearts from public, anon, authenticated;
grant select on public.house_token_ledger, public.house_awards, public.house_items, public.house_finishes_owned,
  public.house_rooms, public.house_room_hearts to authenticated;

-- The house owner, or the partner on an active couple with her, can see the house. Tokens stay owner-only.
create function public._house_can_view(p_owner uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select (select auth.uid()) = p_owner or exists (
    select 1 from public.companion_bonds b
    where b.status = 'active' and b.companion_id = p_owner and b.inviter_id = (select auth.uid()));
$$;
revoke all on function public._house_can_view(uuid) from public, anon, service_role;
grant execute on function public._house_can_view(uuid) to authenticated;

create policy house_ledger_own_read on public.house_token_ledger for select to authenticated using ((select auth.uid()) = owner_id);
create policy house_awards_own_read on public.house_awards for select to authenticated using ((select auth.uid()) = owner_id);
create policy house_items_view on public.house_items for select to authenticated using (public._house_can_view(owner_id));
create policy house_finishes_view on public.house_finishes_owned for select to authenticated using (public._house_can_view(owner_id));
create policy house_rooms_view on public.house_rooms for select to authenticated using (public._house_can_view(owner_id));
create policy house_hearts_view on public.house_room_hearts for select to authenticated
  using ((select auth.uid()) in (house_owner, from_user));
-- No insert / update / delete policies or grants: every write goes through the owner-checked RPCs below.

create function private.house_balance(p_owner uuid) returns integer
language sql stable security definer set search_path = '' as $$
  select coalesce(sum(amount), 0)::integer from public.house_token_ledger where owner_id = p_owner;
$$;
revoke all on function private.house_balance(uuid) from public, anon, authenticated, service_role;

-- Credit a source up to its full amount (first time: p_amount). Idempotent per source.
create function private.house_grant(p_owner uuid, p_source text, p_reason text, p_amount integer, p_label text) returns integer
language plpgsql security definer set search_path = '' as $$
declare a public.house_awards%rowtype; v_give integer;
begin
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('house:' || p_owner::text, 0));
  select * into a from public.house_awards where owner_id = p_owner and source_key = p_source for update;
  if not found then
    if coalesce(p_amount, 0) < 1 then return 0; end if;
    insert into public.house_awards (owner_id, source_key, reason, full_amount, net_amount, active)
    values (p_owner, p_source, p_reason, p_amount, p_amount, true);
    v_give := p_amount;
  else
    if a.active then return 0; end if;
    v_give := a.full_amount - a.net_amount;   -- only what an undo actually took back
    update public.house_awards set active = true, net_amount = full_amount, updated_at = pg_catalog.now()
      where owner_id = p_owner and source_key = p_source;
  end if;
  if v_give > 0 then
    insert into public.house_token_ledger (owner_id, amount, reason, source_key, label) values (p_owner, v_give, p_reason, p_source, p_label);
  end if;
  return v_give;
end $$;
revoke all on function private.house_grant(uuid, text, text, integer, text) from public, anon, authenticated, service_role;

-- Take a source back, but only what is still unspent. Never below zero.
create function private.house_reverse(p_owner uuid, p_source text, p_label text) returns integer
language plpgsql security definer set search_path = '' as $$
declare a public.house_awards%rowtype; v_take integer;
begin
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('house:' || p_owner::text, 0));
  select * into a from public.house_awards where owner_id = p_owner and source_key = p_source for update;
  if not found or not a.active then return 0; end if;
  v_take := greatest(0, least(a.net_amount, private.house_balance(p_owner)));
  update public.house_awards set active = false, net_amount = a.net_amount - v_take, updated_at = pg_catalog.now()
    where owner_id = p_owner and source_key = p_source;
  if v_take > 0 then
    insert into public.house_token_ledger (owner_id, amount, reason, source_key, label) values (p_owner, -v_take, 'undo', p_source, p_label);
  end if;
  return v_take;
end $$;
revoke all on function private.house_reverse(uuid, text, text) from public, anon, authenticated, service_role;

-- Re-check one room and the whole board for this couple / week and grant or take back the clear bonuses.
create function private.house_sync_clears(p_bond uuid, p_owner uuid, p_week date, p_room text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_cfg private.house_config%rowtype; v_total integer; v_done integer; v_hers integer; v_key text;
begin
  select * into v_cfg from private.house_config where id;
  if p_room is not null then
    select count(*), count(*) filter (where i.done_at is not null), count(*) filter (where i.done_by = p_owner)
      into v_total, v_done, v_hers
      from public.chore_items i join private.house_area_rooms m on m.area = i.area
      where i.bond_id = p_bond and i.week_start = p_week and m.room = p_room;
    v_key := 'room:' || p_bond::text || ':' || p_week::text || ':' || p_room;
    if v_total > 0 and v_done = v_total and v_hers > 0 then
      perform private.house_grant(p_owner, v_key, 'room_clear', v_cfg.room_clear_bonus, 'Room cleared: ' || p_room);
    else
      perform private.house_reverse(p_owner, v_key, 'Room no longer cleared: ' || p_room);
    end if;
  end if;
  select count(*), count(*) filter (where i.done_at is not null), count(*) filter (where i.done_by = p_owner)
    into v_total, v_done, v_hers
    from public.chore_items i where i.bond_id = p_bond and i.week_start = p_week;
  v_key := 'board:' || p_bond::text || ':' || p_week::text;
  if v_total > 0 and v_done = v_total and v_hers > 0 then
    perform private.house_grant(p_owner, v_key, 'board_clear', v_cfg.board_clear_bonus, 'Whole board cleared');
  else
    perform private.house_reverse(p_owner, v_key, 'Board no longer cleared');
  end if;
end $$;
revoke all on function private.house_sync_clears(uuid, uuid, date, text) from public, anon, authenticated, service_role;

create function private.house_on_chore_change() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_owner uuid; v_room text; v_cfg private.house_config%rowtype;
begin
  if new.done_by is not distinct from old.done_by and new.done_at is not distinct from old.done_at then return new; end if;
  select b.companion_id into v_owner from public.companion_bonds b where b.id = new.bond_id;
  if v_owner is null then return new; end if;
  select * into v_cfg from private.house_config where id;
  select m.room into v_room from private.house_area_rooms m where m.area = new.area;
  -- Her own finish earns; her finish undone (or handed to someone else) takes back the unspent part.
  if new.done_by = v_owner and new.done_at is not null and (old.done_by is distinct from v_owner or old.done_at is null) then
    perform private.house_grant(v_owner, 'chore:' || new.id::text, 'chore', v_cfg.tokens_per_chore, 'Chore: ' || new.name);
  elsif old.done_by = v_owner and old.done_at is not null and (new.done_by is distinct from v_owner or new.done_at is null) then
    perform private.house_reverse(v_owner, 'chore:' || new.id::text, 'Undo: ' || new.name);
  end if;
  -- Any finish or undo by either person can clear or un-clear a room or the board.
  perform private.house_sync_clears(new.bond_id, v_owner, new.week_start, v_room);
  return new;
end $$;
revoke all on function private.house_on_chore_change() from public, anon, authenticated, service_role;

create trigger chore_items_house_tokens after update of done_by, done_at on public.chore_items
  for each row execute function private.house_on_chore_change();

-- The companion of the caller's active couple, and whether the caller is her.
create function private.house_owner_for_caller() returns uuid
language plpgsql stable security definer set search_path = '' as $$
declare u uuid := auth.uid(); v uuid;
begin
  if u is null then raise exception 'Sign-in required' using errcode = '28000'; end if;
  select b.companion_id into v from public.companion_bonds b
    where b.status = 'active' and u in (b.inviter_id, b.companion_id)
    order by b.created_at desc limit 1;
  if v is null then raise exception 'Companion connection required' using errcode = '42501'; end if;
  return v;
end $$;
revoke all on function private.house_owner_for_caller() from public, anon, authenticated, service_role;

create function private.house_require_owner() returns uuid
language plpgsql security definer set search_path = '' as $$
declare v uuid := private.house_owner_for_caller();
begin
  if v <> auth.uid() then raise exception 'Only the house owner can change the house' using errcode = '42501'; end if;
  return v;
end $$;
revoke all on function private.house_require_owner() from public, anon, authenticated, service_role;

-- Room chores she finished (all weeks), for the faster unlock.
create function private.house_room_counts(p_owner uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(pg_catalog.jsonb_object_agg(room, n), '{}'::jsonb) from (
    select m.room, count(*) n from public.chore_items i join private.house_area_rooms m on m.area = i.area
    where i.done_by = p_owner and i.done_at is not null and m.room is not null group by m.room) x;
$$;
revoke all on function private.house_room_counts(uuid) from public, anon, authenticated, service_role;

create function private.house_effective_level(p_item private.house_catalog, p_counts jsonb, p_cfg private.house_config)
returns integer language sql stable security definer set search_path = '' as $$
  select greatest(1, coalesce(p_item.unlock_level, (select s.unlock_level from private.house_sets s where s.key = p_item.set_key))
    - case when p_item.room is null then 0 else least(p_cfg.max_room_discount,
        coalesce((p_counts->>p_item.room)::integer, 0) / p_cfg.chores_per_room_discount) end);
$$;
revoke all on function private.house_effective_level(private.house_catalog, jsonb, private.house_config) from public, anon, authenticated, service_role;

-- Everything the house screen needs. The owner gets tokens and the shop; the partner gets a read-only view.
create function public.house_state() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare u uuid := auth.uid(); v_owner uuid; v_cfg private.house_config%rowtype; v_counts jsonb; v_level integer;
  v_is_owner boolean; v_tz text; v_day date;
begin
  v_owner := private.house_owner_for_caller();
  v_is_owner := v_owner = u;
  select * into v_cfg from private.house_config where id;
  v_counts := private.house_room_counts(v_owner);
  v_level := public.companion_level_for_xp(public._companion_lifetime_xp(v_owner));
  select public.quest_timezone(b.inviter_id) into v_tz from public.companion_bonds b
    where b.status = 'active' and b.companion_id = v_owner order by b.created_at desc limit 1;
  v_day := public.quest_game_day(pg_catalog.now(), coalesce(v_tz, 'America/Chicago'));
  return pg_catalog.jsonb_build_object(
    'viewer', case when v_is_owner then 'owner' else 'visitor' end,
    'level', v_level,
    'grid', pg_catalog.jsonb_build_object('cols', v_cfg.grid_cols, 'rows', v_cfg.grid_rows),
    'tokens', case when v_is_owner then private.house_balance(v_owner) else null end,
    'earn', pg_catalog.jsonb_build_object('chore', v_cfg.tokens_per_chore, 'room_clear', v_cfg.room_clear_bonus, 'board_clear', v_cfg.board_clear_bonus,
      'chores_per_room_discount', v_cfg.chores_per_room_discount, 'max_room_discount', v_cfg.max_room_discount),
    'room_chores', v_counts,
    'rooms', coalesce((select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('room', r.room, 'wallpaper', r.wallpaper, 'floor', r.floor, 'light', r.light))
      from public.house_rooms r where r.owner_id = v_owner), '[]'::jsonb),
    'items', coalesce((select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('id', i.id, 'key', i.item_key, 'room', i.room, 'x', i.x, 'y', i.y, 'rot', i.rot) order by i.created_at)
      from public.house_items i where i.owner_id = v_owner), '[]'::jsonb),
    'finishes', coalesce((select pg_catalog.jsonb_agg(f.item_key) from public.house_finishes_owned f where f.owner_id = v_owner), '[]'::jsonb),
    'hearts', coalesce((select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('room', h.room, 'day', h.game_day, 'mine', h.from_user = u) order by h.created_at desc)
      from (select * from public.house_room_hearts where house_owner = v_owner and game_day >= v_day - 6) h), '[]'::jsonb),
    'today', v_day,
    'catalog', case when v_is_owner then coalesce((select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
        'key', c.key, 'name', c.name, 'set', c.set_key, 'set_name', s.name, 'kind', c.kind, 'room', c.room, 'layer', c.layer,
        'w', c.w, 'h', c.h, 'price', c.price, 'unlock_level', private.house_effective_level(c, v_counts, v_cfg),
        'base_level', coalesce(c.unlock_level, s.unlock_level)) order by s.sort, c.sort)
      from private.house_catalog c join private.house_sets s on s.key = c.set_key where c.active), '[]'::jsonb)
      else coalesce((select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('key', c.key, 'name', c.name, 'kind', c.kind, 'layer', c.layer, 'w', c.w, 'h', c.h))
      from private.house_catalog c), '[]'::jsonb) end,
    'recent', case when v_is_owner then coalesce((select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('amount', l.amount, 'reason', l.reason, 'label', l.label, 'at', l.created_at))
      from (select * from public.house_token_ledger where owner_id = v_owner order by created_at desc limit 8) l), '[]'::jsonb) else '[]'::jsonb end);
end $$;

create function public.house_buy(p_key text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_owner uuid := private.house_require_owner(); c private.house_catalog%rowtype; v_cfg private.house_config%rowtype;
  v_level integer; v_bal integer; v_id uuid;
begin
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('house:' || v_owner::text, 0));
  select * into c from private.house_catalog where key = p_key and active;
  if not found then raise exception 'Item not found' using errcode = 'P0002'; end if;
  select * into v_cfg from private.house_config where id;
  v_level := public.companion_level_for_xp(public._companion_lifetime_xp(v_owner));
  if private.house_effective_level(c, private.house_room_counts(v_owner), v_cfg) > v_level then
    raise exception 'Not unlocked yet' using errcode = '22023';
  end if;
  if c.kind in ('wallpaper','floor','light') and exists (select 1 from public.house_finishes_owned where owner_id = v_owner and item_key = c.key) then
    return pg_catalog.jsonb_build_object('ok', true, 'already', true, 'tokens', private.house_balance(v_owner));
  end if;
  v_bal := private.house_balance(v_owner);
  if v_bal < c.price then raise exception 'Not enough home tokens' using errcode = '22023'; end if;
  if c.kind in ('wallpaper','floor','light') then
    insert into public.house_finishes_owned (owner_id, item_key, price_paid) values (v_owner, c.key, c.price);
  else
    insert into public.house_items (owner_id, item_key, price_paid) values (v_owner, c.key, c.price) returning id into v_id;
  end if;
  if c.price > 0 then
    insert into public.house_token_ledger (owner_id, amount, reason, source_key, label)
    values (v_owner, -c.price, 'purchase', 'buy:' || coalesce(v_id::text, c.key) || ':' || gen_random_uuid()::text, 'Bought: ' || c.name);
  end if;
  return pg_catalog.jsonb_build_object('ok', true, 'already', false, 'id', v_id, 'tokens', private.house_balance(v_owner));
end $$;

-- Place / move / rotate (room + x + y + rot) or store (room null). Validates the grid and overlaps per layer.
create function public.house_place(p_item uuid, p_room text, p_x integer, p_y integer, p_rot integer) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_owner uuid := private.house_require_owner(); it public.house_items%rowtype; c private.house_catalog%rowtype;
  v_cfg private.house_config%rowtype; w integer; h integer; o record; ow integer; oh integer; oc private.house_catalog%rowtype;
begin
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('house:' || v_owner::text, 0));
  select * into it from public.house_items where id = p_item and owner_id = v_owner for update;
  if not found then raise exception 'Item not found' using errcode = 'P0002'; end if;
  if p_room is null then
    update public.house_items set room = null, x = null, y = null, updated_at = pg_catalog.now() where id = it.id;
    return pg_catalog.jsonb_build_object('ok', true, 'stored', true);
  end if;
  if p_room not in ('kitchen','bathroom','bedroom','living','laundry','entry') then raise exception 'Unknown room' using errcode = '22023'; end if;
  if coalesce(p_rot, 0) not in (0, 90, 180, 270) then raise exception 'Bad rotation' using errcode = '22023'; end if;
  select * into c from private.house_catalog where key = it.item_key;
  select * into v_cfg from private.house_config where id;
  w := case when p_rot in (90, 270) then c.h else c.w end;
  h := case when p_rot in (90, 270) then c.w else c.h end;
  if c.layer = 'wall' then
    if p_y <> 0 then raise exception 'Wall items go on the wall row' using errcode = '22023'; end if;
    h := 1;
  elsif p_y < 1 then raise exception 'Floor items go on the floor' using errcode = '22023';
  end if;
  if p_x < 0 or p_y < 0 or p_x + w > v_cfg.grid_cols or p_y + h > v_cfg.grid_rows then
    raise exception 'That spot is outside the room' using errcode = '22023';
  end if;
  for o in select * from public.house_items where owner_id = v_owner and room = p_room and id <> it.id loop
    select * into oc from private.house_catalog where key = o.item_key;
    if oc.layer is distinct from c.layer then continue; end if;
    ow := case when o.rot in (90, 270) then oc.h else oc.w end;
    oh := case when oc.layer = 'wall' then 1 when o.rot in (90, 270) then oc.w else oc.h end;
    if p_x < o.x + ow and o.x < p_x + w and p_y < o.y + oh and o.y < p_y + h then
      raise exception 'Something is already there' using errcode = '23P01';
    end if;
  end loop;
  update public.house_items set room = p_room, x = p_x, y = p_y, rot = coalesce(p_rot, 0), updated_at = pg_catalog.now() where id = it.id;
  return pg_catalog.jsonb_build_object('ok', true, 'stored', false);
end $$;

create function public.house_set_finish(p_room text, p_kind text, p_key text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_owner uuid := private.house_require_owner();
begin
  if p_room not in ('kitchen','bathroom','bedroom','living','laundry','entry') then raise exception 'Unknown room' using errcode = '22023'; end if;
  if p_kind not in ('wallpaper','floor','light') then raise exception 'Unknown finish' using errcode = '22023'; end if;
  if p_key is not null and not exists (
    select 1 from public.house_finishes_owned f join private.house_catalog c on c.key = f.item_key
    where f.owner_id = v_owner and f.item_key = p_key and c.kind = p_kind) then
    raise exception 'You do not own that yet' using errcode = '22023';
  end if;
  insert into public.house_rooms (owner_id, room) values (v_owner, p_room) on conflict do nothing;
  update public.house_rooms set
    wallpaper = case when p_kind = 'wallpaper' then p_key else wallpaper end,
    floor = case when p_kind = 'floor' then p_key else floor end,
    light = case when p_kind = 'light' then p_key else light end,
    updated_at = pg_catalog.now()
  where owner_id = v_owner and room = p_room;
  return pg_catalog.jsonb_build_object('ok', true);
end $$;

-- Partner only: one heart per room per game day. The owner cannot heart her own house.
create function public.house_heart(p_room text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare u uuid := auth.uid(); v_owner uuid := private.house_owner_for_caller(); v_tz text; v_day date; v_new uuid;
begin
  if v_owner = u then raise exception 'Hearts are for visitors' using errcode = '42501'; end if;
  if p_room not in ('kitchen','bathroom','bedroom','living','laundry','entry') then raise exception 'Unknown room' using errcode = '22023'; end if;
  v_tz := public.quest_timezone(u);
  v_day := public.quest_game_day(pg_catalog.now(), coalesce(v_tz, 'America/Chicago'));
  insert into public.house_room_hearts (house_owner, from_user, room, game_day) values (v_owner, u, p_room, v_day)
    on conflict do nothing returning id into v_new;
  return pg_catalog.jsonb_build_object('ok', true, 'already', v_new is null);
end $$;

revoke all on function public.house_state() from public, anon;
revoke all on function public.house_buy(text) from public, anon;
revoke all on function public.house_place(uuid, text, integer, integer, integer) from public, anon;
revoke all on function public.house_set_finish(text, text, text) from public, anon;
revoke all on function public.house_heart(text) from public, anon;
grant execute on function public.house_state() to authenticated;
grant execute on function public.house_buy(text) to authenticated;
grant execute on function public.house_place(uuid, text, integer, integer, integer) to authenticated;
grant execute on function public.house_set_finish(text, text, text) to authenticated;
grant execute on function public.house_heart(text) to authenticated;

notify pgrst, 'reload schema';
