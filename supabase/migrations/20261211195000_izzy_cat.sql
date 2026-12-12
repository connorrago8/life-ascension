-- Izzy's cat companion. TEST first: njqwwimzrsunheehnnnt.
-- Do not apply to production without Connor's approval.
--
-- Additive only: four private config tables, three owner-read tables, eight RPCs.
-- Cosmetic only. Treats are earned from daily mini-games (once per game per 5 AM Chicago game day),
-- spent at fixed prices, never bought with money, never random. No XP is written here.
-- Only the companion account of an active bond (Izzy) can own a cat. Connor's account gets an error
-- from every write RPC and owner-only RLS hides her rows from him.
-- Tunable values live in private.cat_config / cat_games / cat_items / cat_furs (mirrored in lib/cat/config.ts).
-- Reverse with supabase/rollbacks/20261211195000_izzy_cat_down.sql.

create schema if not exists private;

create table private.cat_config (
  id boolean primary key default true check (id),
  unlock_level integer not null default 10 check (unlock_level between 1 and 200),
  away_after_hours integer not null default 36 check (away_after_hours between 1 and 720),
  wordle_epoch date not null default '2021-06-19',
  wordle_day_slack integer not null default 1 check (wordle_day_slack between 0 and 3),
  updated_at timestamptz not null default pg_catalog.now()
);
insert into private.cat_config default values;

create table private.cat_games (
  game text primary key check (game in ('word','memory','number','wordle')),
  treats integer not null check (treats between 0 and 100),
  sort smallint not null
);
insert into private.cat_games (game, treats, sort) values
  ('word', 3, 1), ('memory', 2, 2), ('number', 2, 3), ('wordle', 3, 4);

create table private.cat_furs (
  fur text primary key check (fur ~ '^[a-z_]{2,24}$'),
  unlock_level integer not null check (unlock_level between 1 and 200),
  sort smallint not null
);
insert into private.cat_furs (fur, unlock_level, sort) values
  ('orange_tabby', 10, 1), ('calico', 12, 2), ('tuxedo', 18, 3), ('white_persian', 25, 4), ('galaxy', 50, 5);

create table private.cat_items (
  item_id text primary key check (item_id ~ '^[a-z_]{2,24}$'),
  slot text not null check (slot in ('eyes','head','neck','back','bowl')),
  source text not null check (source in ('shop','streak')),
  price integer check (price is null or price between 1 and 10000),
  streak_days integer check (streak_days is null or streak_days between 1 and 365),
  sort smallint not null,
  check ((source = 'shop' and price is not null and streak_days is null)
      or (source = 'streak' and streak_days is not null and price is null))
);
insert into private.cat_items (item_id, slot, source, price, streak_days, sort) values
  ('sunglasses', 'eyes', 'shop', 12, null, 1),
  ('bow', 'head', 'shop', 8, null, 2),
  ('battle_collar', 'neck', 'shop', 25, null, 3),
  ('cape', 'back', 'shop', 40, null, 4),
  ('crown', 'head', 'shop', 60, null, 5),
  ('jingle_bell', 'neck', 'streak', null, 7, 6),
  ('golden_bowl', 'bowl', 'streak', null, 30, 7);

do $$ declare t text; begin
  foreach t in array array['cat_config','cat_games','cat_furs','cat_items'] loop
    execute format('alter table private.%I enable row level security', t);
    execute format('revoke all on private.%I from public, anon, authenticated, service_role', t);
  end loop;
end $$;

create table public.cat_companions (
  owner_id uuid primary key references auth.users(id) on delete cascade,
  name text check (name is null or char_length(name) between 1 and 24),
  fur text not null default 'orange_tabby' references private.cat_furs(fur),
  worn text[] not null default '{}'::text[] check (cardinality(worn) <= 5),
  treats integer not null default 0 check (treats >= 0),
  treats_earned integer not null default 0 check (treats_earned >= 0),
  tag_along boolean not null default true,
  carrier_opened_at timestamptz not null default pg_catalog.now(),
  named_at timestamptz,
  last_seen_at timestamptz not null default pg_catalog.now(),
  updated_at timestamptz not null default pg_catalog.now()
);

create table public.cat_items_owned (
  owner_id uuid not null references public.cat_companions(owner_id) on delete cascade,
  item_id text not null references private.cat_items(item_id),
  acquired_at timestamptz not null default pg_catalog.now(),
  primary key (owner_id, item_id)
);

create table public.cat_game_plays (
  owner_id uuid not null references public.cat_companions(owner_id) on delete cascade,
  game_day date not null,
  game text not null references private.cat_games(game),
  treats integer not null check (treats between 0 and 100),
  detail jsonb not null default '{}'::jsonb check (pg_catalog.octet_length(detail::text) <= 1200),
  played_at timestamptz not null default pg_catalog.now(),
  primary key (owner_id, game_day, game)
);

do $$ declare t text; begin
  foreach t in array array['cat_companions','cat_items_owned','cat_game_plays'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('alter table public.%I force row level security', t);
    execute format('revoke all on public.%I from public, anon, authenticated', t);
    execute format('grant select on public.%I to authenticated', t);
    execute format('create policy %I on public.%I for select to authenticated using ((select auth.uid()) = owner_id)', t || '_owner_read', t);
  end loop;
end $$;

-- Caller must be signed in and be the companion of an active bond. Returns the caller's id.
create function private._cat_owner() returns uuid
language plpgsql stable security definer set search_path = '' as $$
declare v uuid := auth.uid();
begin
  if v is null then raise exception 'Sign-in required' using errcode = '28000'; end if;
  if not exists (select 1 from public.companion_bonds b where b.status = 'active' and b.companion_id = v) then
    raise exception 'The cat lives on Izzy''s account' using errcode = '42501';
  end if;
  return v;
end $$;

create function private._cat_streak(p_owner uuid, p_today date) returns integer
language sql stable security definer set search_path = '' as $$
  with days as (
    select distinct game_day d from public.cat_game_plays where owner_id = p_owner and game_day <= p_today
  ), start as (
    select max(d) s from days having max(d) >= p_today - 1
  ), ranked as (
    select d, row_number() over (order by d desc) rn from days
  )
  select coalesce((select count(*)::integer from ranked, start where ranked.d = start.s - (ranked.rn - 1)::integer), 0)
$$;

-- Validates NYT Wordle share text (grid text only). Raises 22023 with a plain message when invalid.
create function private._cat_wordle_check(p_text text, p_today date) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_cfg private.cat_config%rowtype;
  v_lines text[];
  v_head text[];
  v_rows text[] := '{}';
  v_line text;
  v_num integer;
  v_expected integer;
  v_tries integer;
  i integer;
begin
  select * into v_cfg from private.cat_config;
  if p_text is null or length(p_text) > 600 then
    raise exception 'Paste the Wordle share text' using errcode = '22023';
  end if;
  v_lines := array(
    select btrim(pg_catalog.translate(l, E'\uFE0F\u00A0\r', '  '))
    from pg_catalog.regexp_split_to_table(p_text, E'\n') with ordinality as t(l, n)
    where btrim(pg_catalog.translate(l, E'\uFE0F\u00A0\r', '  ')) <> ''
    order by n);
  if coalesce(array_length(v_lines, 1), 0) < 2 then
    raise exception 'Paste the whole share, header and grid' using errcode = '22023';
  end if;
  v_head := pg_catalog.regexp_match(v_lines[1], '^Wordle[[:space:]]+([0-9][0-9,.]{0,6})[[:space:]]+([1-6X])/6(\*?)$');
  if v_head is null then
    raise exception 'The first line should look like "Wordle 1,642 4/6"' using errcode = '22023';
  end if;
  v_num := pg_catalog.replace(pg_catalog.replace(v_head[1], ',', ''), '.', '')::integer;
  v_expected := p_today - v_cfg.wordle_epoch;
  if abs(v_num - v_expected) > v_cfg.wordle_day_slack then
    raise exception 'That is not today''s Wordle' using errcode = '22023';
  end if;
  for i in 2 .. array_length(v_lines, 1) loop
    v_line := v_lines[i];
    if v_line ~ '^https?://' then continue; end if;
    if v_line !~ '^[⬛⬜🟨🟩🟧🟦]{5}$' then
      raise exception 'Each grid row should be 5 squares' using errcode = '22023';
    end if;
    v_rows := v_rows || v_line;
  end loop;
  v_tries := coalesce(array_length(v_rows, 1), 0);
  if v_head[2] = 'X' then
    if v_tries <> 6 then raise exception 'An X/6 grid has 6 rows' using errcode = '22023'; end if;
  elsif v_tries <> v_head[2]::integer then
    raise exception 'The grid rows do not match the score' using errcode = '22023';
  end if;
  for i in 1 .. v_tries loop
    if (v_rows[i] ~ '^[🟩🟧]{5}$') <> (v_head[2] <> 'X' and i = v_tries) then
      raise exception 'Only the last row of a solved grid can be all correct' using errcode = '22023';
    end if;
  end loop;
  return pg_catalog.jsonb_build_object('puzzle', v_num, 'score', v_head[2], 'hard', v_head[3] = '*',
    'grid', pg_catalog.array_to_string(v_rows, E'\n'));
end $$;

create function public.cat_state(p_touch boolean default true) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_cfg private.cat_config%rowtype;
  v_cat public.cat_companions%rowtype;
  v_today date := public.apple_health_game_day(pg_catalog.now());
  v_level integer;
  v_away boolean := false;
begin
  if v_uid is null then raise exception 'Sign-in required' using errcode = '28000'; end if;
  if not exists (select 1 from public.companion_bonds b where b.status = 'active' and b.companion_id = v_uid) then
    return pg_catalog.jsonb_build_object('eligible', false);
  end if;
  select * into v_cfg from private.cat_config;
  v_level := public.crypt_level_for_owner(v_uid);
  select * into v_cat from public.cat_companions where owner_id = v_uid;
  if found then
    v_away := v_cat.last_seen_at < pg_catalog.now() - pg_catalog.make_interval(hours => v_cfg.away_after_hours);
    if coalesce(p_touch, true) then
      update public.cat_companions set last_seen_at = pg_catalog.now() where owner_id = v_uid;
    end if;
  end if;
  return pg_catalog.jsonb_build_object(
    'eligible', true,
    'level', v_level,
    'xp', public.lifetime_xp_total(v_uid),
    'unlockLevel', v_cfg.unlock_level,
    'gameDay', v_today,
    'streak', private._cat_streak(v_uid, v_today),
    'cat', case when v_cat.owner_id is null then null else pg_catalog.jsonb_build_object(
      'name', v_cat.name, 'fur', v_cat.fur, 'worn', pg_catalog.to_jsonb(v_cat.worn), 'treats', v_cat.treats,
      'treatsEarned', v_cat.treats_earned, 'tagAlong', v_cat.tag_along, 'namedAt', v_cat.named_at,
      'openedAt', v_cat.carrier_opened_at, 'wasAway', v_away) end,
    'owned', coalesce((select pg_catalog.jsonb_agg(o.item_id order by o.acquired_at) from public.cat_items_owned o where o.owner_id = v_uid), '[]'::jsonb),
    'playsToday', coalesce((select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('game', p.game, 'treats', p.treats, 'detail', p.detail))
      from public.cat_game_plays p where p.owner_id = v_uid and p.game_day = v_today), '[]'::jsonb),
    'catalog', pg_catalog.jsonb_build_object(
      'games', (select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('game', g.game, 'treats', g.treats) order by g.sort) from private.cat_games g),
      'furs', (select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('fur', f.fur, 'unlockLevel', f.unlock_level) order by f.sort) from private.cat_furs f),
      'items', (select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('id', it.item_id, 'slot', it.slot, 'source', it.source,
        'price', it.price, 'streakDays', it.streak_days) order by it.sort) from private.cat_items it)));
end $$;

create function public.cat_open_carrier() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := private._cat_owner(); v_unlock integer; v_level integer;
begin
  select unlock_level into v_unlock from private.cat_config;
  v_level := public.crypt_level_for_owner(v_uid);
  if v_level < v_unlock then
    raise exception 'The carrier opens at level %', v_unlock using errcode = '22023';
  end if;
  insert into public.cat_companions (owner_id) values (v_uid) on conflict (owner_id) do nothing;
  return pg_catalog.jsonb_build_object('opened', true);
end $$;

create function public.cat_set_name(p_name text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := private._cat_owner(); v_name text := btrim(coalesce(p_name, ''));
begin
  if char_length(v_name) not between 1 and 24 or v_name ~ '[[:cntrl:]<>]' then
    raise exception 'Pick a name with 1 to 24 characters' using errcode = '22023';
  end if;
  update public.cat_companions set name = v_name, named_at = coalesce(named_at, pg_catalog.now()), updated_at = pg_catalog.now()
  where owner_id = v_uid;
  if not found then raise exception 'Open the mystery carrier first' using errcode = '22023'; end if;
  return pg_catalog.jsonb_build_object('name', v_name);
end $$;

create function public.cat_set_look(p_fur text, p_worn text[], p_tag_along boolean) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := private._cat_owner(); v_level integer; v_worn text[] := coalesce(p_worn, '{}');
begin
  if not exists (select 1 from public.cat_companions where owner_id = v_uid) then
    raise exception 'Open the mystery carrier first' using errcode = '22023';
  end if;
  v_level := public.crypt_level_for_owner(v_uid);
  if not exists (select 1 from private.cat_furs f where f.fur = p_fur and f.unlock_level <= v_level) then
    raise exception 'That fur is not unlocked yet' using errcode = '22023';
  end if;
  if cardinality(v_worn) > 5
    or exists (select 1 from unnest(v_worn) w where not exists (select 1 from public.cat_items_owned o where o.owner_id = v_uid and o.item_id = w))
    or (select count(distinct it.slot) from private.cat_items it where it.item_id = any(v_worn)) <> (select count(distinct w) from unnest(v_worn) w) then
    raise exception 'Wear items you own, one per spot' using errcode = '22023';
  end if;
  update public.cat_companions set fur = p_fur, worn = v_worn, tag_along = coalesce(p_tag_along, tag_along), updated_at = pg_catalog.now()
  where owner_id = v_uid;
  return pg_catalog.jsonb_build_object('fur', p_fur, 'worn', pg_catalog.to_jsonb(v_worn));
end $$;

create function public.cat_buy(p_item text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := private._cat_owner(); v_price integer; v_treats integer;
begin
  select price into v_price from private.cat_items where item_id = p_item and source = 'shop';
  if v_price is null then raise exception 'That item is not in the shop' using errcode = '22023'; end if;
  select treats into v_treats from public.cat_companions where owner_id = v_uid for update;
  if v_treats is null then raise exception 'Open the mystery carrier first' using errcode = '22023'; end if;
  if exists (select 1 from public.cat_items_owned where owner_id = v_uid and item_id = p_item) then
    return pg_catalog.jsonb_build_object('bought', false, 'already', true, 'treats', v_treats);
  end if;
  if v_treats < v_price then raise exception 'Not enough treats yet' using errcode = '22023'; end if;
  update public.cat_companions set treats = treats - v_price, updated_at = pg_catalog.now() where owner_id = v_uid;
  insert into public.cat_items_owned (owner_id, item_id) values (v_uid, p_item);
  return pg_catalog.jsonb_build_object('bought', true, 'already', false, 'treats', v_treats - v_price);
end $$;

create function public.cat_record_play(p_game text, p_detail jsonb default '{}'::jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := private._cat_owner();
  v_today date := public.apple_health_game_day(pg_catalog.now());
  v_treats integer;
  v_detail jsonb := coalesce(p_detail, '{}'::jsonb);
  v_inserted boolean := false;
  v_streak integer;
  v_new jsonb;
begin
  if not exists (select 1 from public.cat_companions where owner_id = v_uid) then
    raise exception 'Open the mystery carrier first' using errcode = '22023';
  end if;
  select treats into v_treats from private.cat_games where game = p_game;
  if v_treats is null then raise exception 'Unknown game' using errcode = '22023'; end if;
  if pg_catalog.jsonb_typeof(v_detail) <> 'object' or pg_catalog.octet_length(v_detail::text) > 1000 then
    raise exception 'Invalid game result' using errcode = '22023';
  end if;
  if p_game = 'wordle' then
    v_detail := private._cat_wordle_check(v_detail->>'text', v_today);
  end if;
  insert into public.cat_game_plays (owner_id, game_day, game, treats, detail)
  values (v_uid, v_today, p_game, v_treats, v_detail)
  on conflict (owner_id, game_day, game) do nothing;
  v_inserted := found;
  if v_inserted then
    update public.cat_companions set treats = treats + v_treats, treats_earned = treats_earned + v_treats, updated_at = pg_catalog.now()
    where owner_id = v_uid;
  end if;
  v_streak := private._cat_streak(v_uid, v_today);
  with added as (
    insert into public.cat_items_owned (owner_id, item_id)
    select v_uid, it.item_id from private.cat_items it where it.source = 'streak' and it.streak_days <= v_streak
    on conflict do nothing returning item_id)
  select coalesce(pg_catalog.jsonb_agg(item_id), '[]'::jsonb) into v_new from added;
  return pg_catalog.jsonb_build_object('awarded', case when v_inserted then v_treats else 0 end, 'already', not v_inserted,
    'treats', (select treats from public.cat_companions where owner_id = v_uid), 'streak', v_streak, 'newItems', v_new);
end $$;

revoke all on function private._cat_owner() from public, anon, authenticated, service_role;
revoke all on function private._cat_streak(uuid, date) from public, anon, authenticated, service_role;
revoke all on function private._cat_wordle_check(text, date) from public, anon, authenticated, service_role;
revoke all on function public.cat_state(boolean) from public, anon;
revoke all on function public.cat_open_carrier() from public, anon;
revoke all on function public.cat_set_name(text) from public, anon;
revoke all on function public.cat_set_look(text, text[], boolean) from public, anon;
revoke all on function public.cat_buy(text) from public, anon;
revoke all on function public.cat_record_play(text, jsonb) from public, anon;
grant execute on function public.cat_state(boolean) to authenticated;
grant execute on function public.cat_open_carrier() to authenticated;
grant execute on function public.cat_set_name(text) to authenticated;
grant execute on function public.cat_set_look(text, text[], boolean) to authenticated;
grant execute on function public.cat_buy(text) to authenticated;
grant execute on function public.cat_record_play(text, jsonb) to authenticated;

notify pgrst, 'reload schema';
