-- TEST only. Seasonal cosmetics are earned from ordinary completions. They pay 0 XP.
-- Reverse with supabase/rollbacks/202612060060_season_event_cosmetics_down.sql.

alter table public.companion_cosmetic_catalog drop constraint if exists companion_cosmetic_catalog_grant_kind_check;
alter table public.companion_cosmetic_catalog add constraint companion_cosmetic_catalog_grant_kind_check
  check (grant_kind in ('level', 'activity', 'event'));
alter table public.companion_cosmetic_catalog drop constraint if exists companion_cosmetic_catalog_slot_check;
alter table public.companion_cosmetic_catalog add constraint companion_cosmetic_catalog_slot_check
  check (slot in (
    'top', 'bottom', 'boots', 'gloves', 'jacket', 'head', 'face', 'hair', 'tattoo', 'hip', 'aura', 'companion', 'back', 'accessory', 'held', 'scarf'
  ));
alter table public.companion_cosmetic_catalog add column art_ready boolean not null default true;
alter table public.adventurer_cosmetic_catalog add column grant_kind text not null default 'level' check (grant_kind in ('level', 'event'));
alter table public.adventurer_cosmetic_catalog add column art_ready boolean not null default true;

create table public.season_events (
  event_key text primary key,
  ord smallint not null,
  name text not null,
  month smallint not null,
  theme text not null,
  cosmetic_id text not null unique
);
create table public.season_event_quests (
  quest_key text primary key,
  event_key text not null references public.season_events(event_key),
  ord smallint not null check (ord between 1 and 5),
  role text not null check (role in ('connor_solo', 'izzy_own', 'izzy_activity', 'couple')),
  title text not null,
  flavor text not null
);
create table public.season_event_progress (
  owner_id uuid not null references auth.users(id) on delete cascade,
  event_key text not null references public.season_events(event_key),
  event_year integer not null,
  quest_key text not null references public.season_event_quests(quest_key),
  evidence_kind text not null,
  evidence_id text not null,
  game_day date not null,
  created_at timestamptz not null default pg_catalog.now(),
  primary key (owner_id, event_key, event_year, quest_key)
);
create table public.season_event_awards (
  owner_id uuid not null references auth.users(id) on delete cascade,
  event_key text not null references public.season_events(event_key),
  event_year integer not null,
  cosmetic_id text not null,
  awarded_at timestamptz not null default pg_catalog.now(),
  primary key (owner_id, event_key, event_year)
);
create table public.adventurer_event_owned (
  user_id uuid not null references auth.users(id) on delete cascade,
  cosmetic_id text not null references public.adventurer_cosmetic_catalog(id),
  unlocked_at timestamptz not null default pg_catalog.now(),
  celebrated_at timestamptz null,
  primary key (user_id, cosmetic_id)
);
alter table public.season_events enable row level security;
alter table public.season_event_quests enable row level security;
alter table public.season_event_progress enable row level security;
alter table public.season_event_awards enable row level security;
alter table public.adventurer_event_owned enable row level security;
create policy season_events_read on public.season_events for select to authenticated using (true);
create policy season_event_quests_read on public.season_event_quests for select to authenticated using (true);
create policy season_event_progress_read on public.season_event_progress for select to authenticated using (owner_id = (select auth.uid()));
create policy season_event_awards_read on public.season_event_awards for select to authenticated using (owner_id = (select auth.uid()));
create policy adventurer_event_owned_read on public.adventurer_event_owned for select to authenticated using (user_id = (select auth.uid()));
revoke all on public.season_events, public.season_event_quests, public.season_event_progress, public.season_event_awards, public.adventurer_event_owned from public, anon, authenticated;
grant select on public.season_events, public.season_event_quests, public.season_event_progress, public.season_event_awards, public.adventurer_event_owned to authenticated;

insert into public.season_events(event_key, ord, name, month, theme, cosmetic_id) values
  ('frostbound_lanterns', 1, 'Frostbound Lanterns', 1, 'cyan frost on obsidian streets', 'evt-frostbound-lantern'),
  ('midnight_signals', 2, 'Midnight Signals', 2, 'magenta signal glyphs over charcoal rooftops', 'evt-signal-thread-scarf'),
  ('rift_awakening', 3, 'Rift Awakening', 3, 'aged-gold fractures in dark ancient stone', 'evt-riftglass-brooch'),
  ('stormwalk', 4, 'Stormwalk', 4, 'cyan rain and slate thunderclouds', 'evt-stormstep-boots'),
  ('thornlight', 5, 'Thornlight', 5, 'black vines and gold-lit buds', 'evt-thornlight-circlet'),
  ('solstice_circuit', 6, 'Solstice Circuit', 6, 'neon circuitry beneath midnight sky', 'evt-solstice-wristguards'),
  ('ember_parade', 7, 'Ember Parade', 7, 'ember banners and dark city walls', 'evt-embertrail-cloak'),
  ('night_market', 8, 'Night Market', 8, 'rain-slick stone and gold-lit stalls', 'evt-market-runner-satchel'),
  ('wayfinders_passage', 9, 'Wayfinder''s Passage', 9, 'star maps and shadowed arches', 'evt-wayfinders-lens'),
  ('veilfall', 10, 'Veilfall', 10, 'obsidian fog and restrained magenta runes', 'evt-veilfall-mantle'),
  ('lanternkeepers', 11, 'Lanternkeepers', 11, 'aged-gold pools of lantern light', 'evt-keepers-lantern'),
  ('long_night', 12, 'Long Night', 12, 'silver moonlight and cyan constellations', 'evt-longnight-aura');
insert into public.season_event_quests(quest_key, event_key, ord, role, title, flavor) values
  ('frostbound_lanterns_1', 'frostbound_lanterns', 1, 'connor_solo', 'Light a quiet corner', 'A small step through the season.'),
  ('frostbound_lanterns_2', 'frostbound_lanterns', 2, 'connor_solo', 'Take an evening walk', 'One quiet victory at a time.'),
  ('frostbound_lanterns_3', 'frostbound_lanterns', 3, 'izzy_own', 'Choose a warm ritual', 'Her chapter, her choice.'),
  ('frostbound_lanterns_4', 'frostbound_lanterns', 4, 'izzy_activity', 'Prepare a cozy nook', 'Log what truly happened.'),
  ('frostbound_lanterns_5', 'frostbound_lanterns', 5, 'couple', 'Share a lantern-lit conversation', 'Make one memory together.'),
  ('midnight_signals_1', 'midnight_signals', 1, 'connor_solo', 'Decode a song', 'A small step through the season.'),
  ('midnight_signals_2', 'midnight_signals', 2, 'connor_solo', 'Tidy a digital corner', 'One quiet victory at a time.'),
  ('midnight_signals_3', 'midnight_signals', 3, 'izzy_own', 'Write a note to yourself', 'Her chapter, her choice.'),
  ('midnight_signals_4', 'midnight_signals', 4, 'izzy_activity', 'Create a tiny playlist', 'Log what truly happened.'),
  ('midnight_signals_5', 'midnight_signals', 5, 'couple', 'Trade favorite tracks', 'Make one memory together.'),
  ('rift_awakening_1', 'rift_awakening', 1, 'connor_solo', 'Map your next step', 'A small step through the season.'),
  ('rift_awakening_2', 'rift_awakening', 2, 'connor_solo', 'Finish a lingering task', 'One quiet victory at a time.'),
  ('rift_awakening_3', 'rift_awakening', 3, 'izzy_own', 'Name a personal goal', 'Her chapter, her choice.'),
  ('rift_awakening_4', 'rift_awakening', 4, 'izzy_activity', 'Organize a shelf', 'Log what truly happened.'),
  ('rift_awakening_5', 'rift_awakening', 5, 'couple', 'Sketch a future plan', 'Make one memory together.'),
  ('stormwalk_1', 'stormwalk', 1, 'connor_solo', 'Walk safely in the rain', 'A small step through the season.'),
  ('stormwalk_2', 'stormwalk', 2, 'connor_solo', 'Stretch indoors', 'One quiet victory at a time.'),
  ('stormwalk_3', 'stormwalk', 3, 'izzy_own', 'Choose a calm task', 'Her chapter, her choice.'),
  ('stormwalk_4', 'stormwalk', 4, 'izzy_activity', 'Reset a rainy-day space', 'Log what truly happened.'),
  ('stormwalk_5', 'stormwalk', 5, 'couple', 'Share a rain soundtrack', 'Make one memory together.'),
  ('thornlight_1', 'thornlight', 1, 'connor_solo', 'Notice a new outdoor detail', 'A small step through the season.'),
  ('thornlight_2', 'thornlight', 2, 'connor_solo', 'Care for a plant', 'One quiet victory at a time.'),
  ('thornlight_3', 'thornlight', 3, 'izzy_own', 'Choose a creative project', 'Her chapter, her choice.'),
  ('thornlight_4', 'thornlight', 4, 'izzy_activity', 'Arrange a small display', 'Log what truly happened.'),
  ('thornlight_5', 'thornlight', 5, 'couple', 'Take a slow walk', 'Make one memory together.'),
  ('solstice_circuit_1', 'solstice_circuit', 1, 'connor_solo', 'Practice a skill', 'A small step through the season.'),
  ('solstice_circuit_2', 'solstice_circuit', 2, 'connor_solo', 'Make something by hand', 'One quiet victory at a time.'),
  ('solstice_circuit_3', 'solstice_circuit', 3, 'izzy_own', 'Choose a learning goal', 'Her chapter, her choice.'),
  ('solstice_circuit_4', 'solstice_circuit', 4, 'izzy_activity', 'Try a short craft', 'Log what truly happened.'),
  ('solstice_circuit_5', 'solstice_circuit', 5, 'couple', 'Teach one another a skill', 'Make one memory together.'),
  ('ember_parade_1', 'ember_parade', 1, 'connor_solo', 'Take a sunset photo', 'A small step through the season.'),
  ('ember_parade_2', 'ember_parade', 2, 'connor_solo', 'Refresh your space', 'One quiet victory at a time.'),
  ('ember_parade_3', 'ember_parade', 3, 'izzy_own', 'Choose a summer ritual', 'Her chapter, her choice.'),
  ('ember_parade_4', 'ember_parade', 4, 'izzy_activity', 'Prepare a cool drink', 'Log what truly happened.'),
  ('ember_parade_5', 'ember_parade', 5, 'couple', 'Share a summer evening', 'Make one memory together.'),
  ('night_market_1', 'night_market', 1, 'connor_solo', 'Explore a free local spot', 'A small step through the season.'),
  ('night_market_2', 'night_market', 2, 'connor_solo', 'Organize your favorites', 'One quiet victory at a time.'),
  ('night_market_3', 'night_market', 3, 'izzy_own', 'Choose a simple outing', 'Her chapter, her choice.'),
  ('night_market_4', 'night_market', 4, 'izzy_activity', 'Make a snack at home', 'Log what truly happened.'),
  ('night_market_5', 'night_market', 5, 'couple', 'Host an at-home market', 'Make one memory together.'),
  ('wayfinders_passage_1', 'wayfinders_passage', 1, 'connor_solo', 'Plan a new route', 'A small step through the season.'),
  ('wayfinders_passage_2', 'wayfinders_passage', 2, 'connor_solo', 'Read something new', 'One quiet victory at a time.'),
  ('wayfinders_passage_3', 'wayfinders_passage', 3, 'izzy_own', 'Choose an adventure', 'Her chapter, her choice.'),
  ('wayfinders_passage_4', 'wayfinders_passage', 4, 'izzy_activity', 'Sort a travel drawer', 'Log what truly happened.'),
  ('wayfinders_passage_5', 'wayfinders_passage', 5, 'couple', 'Draw a shared dream map', 'Make one memory together.'),
  ('veilfall_1', 'veilfall', 1, 'connor_solo', 'Create a shadow silhouette', 'A small step through the season.'),
  ('veilfall_2', 'veilfall', 2, 'connor_solo', 'Tell a short story', 'One quiet victory at a time.'),
  ('veilfall_3', 'veilfall', 3, 'izzy_own', 'Choose an autumn ritual', 'Her chapter, her choice.'),
  ('veilfall_4', 'veilfall', 4, 'izzy_activity', 'Decorate a dark corner', 'Log what truly happened.'),
  ('veilfall_5', 'veilfall', 5, 'couple', 'Share a mystery story', 'Make one memory together.'),
  ('lanternkeepers_1', 'lanternkeepers', 1, 'connor_solo', 'Check your lantern kit', 'A small step through the season.'),
  ('lanternkeepers_2', 'lanternkeepers', 2, 'connor_solo', 'Clear a little clutter', 'One quiet victory at a time.'),
  ('lanternkeepers_3', 'lanternkeepers', 3, 'izzy_own', 'Choose a gratitude ritual', 'Her chapter, her choice.'),
  ('lanternkeepers_4', 'lanternkeepers', 4, 'izzy_activity', 'Write a thank-you note', 'Log what truly happened.'),
  ('lanternkeepers_5', 'lanternkeepers', 5, 'couple', 'Name a shared highlight', 'Make one memory together.'),
  ('long_night_1', 'long_night', 1, 'connor_solo', 'Reflect on the year', 'A small step through the season.'),
  ('long_night_2', 'long_night', 2, 'connor_solo', 'Organize a keepsake', 'One quiet victory at a time.'),
  ('long_night_3', 'long_night', 3, 'izzy_own', 'Choose a restful ritual', 'Her chapter, her choice.'),
  ('long_night_4', 'long_night', 4, 'izzy_activity', 'Create a winter scene', 'Log what truly happened.'),
  ('long_night_5', 'long_night', 5, 'couple', 'Make a year-end memory', 'Make one memory together.');
insert into public.companion_cosmetic_catalog(id, label, slot, unlock_level, sort_order, grant_kind, wear_slot, layer_role, rarity, art_ready) values
  ('evt-frostbound-lantern', 'Frostbound Lantern', 'held', 1, 101, 'event', 'held', 'item', 'rare', false),
  ('evt-signal-thread-scarf', 'Signal Thread Scarf', 'scarf', 1, 102, 'event', 'neckwear', 'item', 'rare', false),
  ('evt-riftglass-brooch', 'Riftglass Brooch', 'face', 1, 103, 'event', 'face_jewelry', 'item', 'epic', false),
  ('evt-stormstep-boots', 'Stormstep Boots', 'boots', 1, 104, 'event', 'feet', 'item', 'rare', false),
  ('evt-thornlight-circlet', 'Thornlight Circlet', 'head', 1, 105, 'event', 'headwear', 'item', 'epic', false),
  ('evt-solstice-wristguards', 'Solstice Wristguards', 'gloves', 1, 106, 'event', 'hands', 'item', 'rare', false),
  ('evt-embertrail-cloak', 'Embertrail Cloak', 'back', 1, 107, 'event', 'back', 'item', 'epic', false),
  ('evt-market-runner-satchel', 'Market Runner Satchel', 'hip', 1, 108, 'event', 'utility', 'item', 'rare', false),
  ('evt-wayfinders-lens', 'Wayfinder''s Lens', 'face', 1, 109, 'event', 'eyes', 'item', 'epic', false),
  ('evt-veilfall-mantle', 'Veilfall Mantle', 'jacket', 1, 110, 'event', 'outerwear', 'item', 'legendary', false),
  ('evt-keepers-lantern', 'Keeper''s Lantern', 'held', 1, 111, 'event', 'held', 'item', 'epic', false),
  ('evt-longnight-aura', 'Longnight Aura', 'aura', 1, 112, 'event', 'aura', 'item', 'legendary', false);
insert into public.adventurer_cosmetic_catalog(id, label, description, slot, unlock_level, sort_order, wear_slot, layer_role, rarity, grant_kind, art_ready) values
  ('evt-frostbound-lantern', 'Frostbound Lantern', 'Frostbound Lantern', 'held', 1, 101, 'held', 'item', 'rare', 'event', false),
  ('evt-signal-thread-scarf', 'Signal Thread Scarf', 'Signal Thread Scarf', 'scarf', 1, 102, 'neckwear', 'item', 'rare', 'event', false),
  ('evt-riftglass-brooch', 'Riftglass Brooch', 'Riftglass Brooch', 'face', 1, 103, 'face_jewelry', 'item', 'epic', 'event', false),
  ('evt-stormstep-boots', 'Stormstep Boots', 'Stormstep Boots', 'boots', 1, 104, 'feet', 'item', 'rare', 'event', false),
  ('evt-thornlight-circlet', 'Thornlight Circlet', 'Thornlight Circlet', 'head', 1, 105, 'headwear', 'item', 'epic', 'event', false),
  ('evt-solstice-wristguards', 'Solstice Wristguards', 'Solstice Wristguards', 'gloves', 1, 106, 'hands', 'item', 'rare', 'event', false),
  ('evt-embertrail-cloak', 'Embertrail Cloak', 'Embertrail Cloak', 'back', 1, 107, 'back', 'item', 'epic', 'event', false),
  ('evt-market-runner-satchel', 'Market Runner Satchel', 'Market Runner Satchel', 'hip', 1, 108, 'utility', 'item', 'rare', 'event', false),
  ('evt-wayfinders-lens', 'Wayfinder''s Lens', 'Wayfinder''s Lens', 'face', 1, 109, 'eyes', 'item', 'epic', 'event', false),
  ('evt-veilfall-mantle', 'Veilfall Mantle', 'Veilfall Mantle', 'jacket', 1, 110, 'outerwear', 'item', 'legendary', 'event', false),
  ('evt-keepers-lantern', 'Keeper''s Lantern', 'Keeper''s Lantern', 'held', 1, 111, 'held', 'item', 'epic', 'event', false),
  ('evt-longnight-aura', 'Longnight Aura', 'Longnight Aura', 'aura', 1, 112, 'aura', 'item', 'legendary', 'event', false);
create function public.season_event_window(p_key text, p_year integer)
returns tstzrange
language sql
stable
set search_path = ''
as $$
  select pg_catalog.tstzrange(
    pg_catalog.make_timestamptz(p_year, e.month, 5, 5, 0, 0, 'America/Chicago'),
    pg_catalog.make_timestamptz(p_year, e.month, 19, 5, 0, 0, 'America/Chicago'),
    '[)'
  )
  from public.season_events e
  where e.event_key = p_key
$$;
revoke all on function public.season_event_window(text, integer) from public, anon, authenticated;

create function public.season_event_current(p_at timestamptz default pg_catalog.now())
returns table(event_key text, event_year integer)
language sql
stable
set search_path = ''
as $$
  select e.event_key, extract(year from p_at at time zone 'America/Chicago')::integer
  from public.season_events e
  where public.season_event_window(e.event_key, extract(year from p_at at time zone 'America/Chicago')::integer) @> p_at
  limit 1
$$;
revoke all on function public.season_event_current(timestamptz) from public, anon;
grant execute on function public.season_event_current(timestamptz) to authenticated;

create function public._season_event_sync(p_owner uuid, p_at timestamptz)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_key text;
  v_year integer;
  v_window tstzrange;
  v_cosmetic text;
  v_who uuid;
begin
  if p_owner is null then return; end if;
  select c.event_key, c.event_year into v_key, v_year from public.season_event_current(p_at) c;
  if v_key is null then return; end if;
  v_window := public.season_event_window(v_key, v_year);
  select cosmetic_id into v_cosmetic from public.season_events where event_key = v_key;

  insert into public.season_event_progress(owner_id, event_key, event_year, quest_key, evidence_kind, evidence_id, game_day)
  select p_owner, v_key, v_year, q.quest_key, 'quest', i.id::text, public.quest_game_day(i.completed_at, 'America/Chicago')
  from public.season_event_quests q
  join public.quests t on public.companion_title_key(t.title) = public.companion_title_key(q.title) and t.owner_id = p_owner
  join public.quest_instances i on i.quest_id = t.id and i.owner_id = p_owner and i.status = 'completed' and i.completed_at is not null
  where q.event_key = v_key and q.role in ('connor_solo', 'izzy_own') and i.completed_at <@ v_window
  on conflict do nothing;

  insert into public.season_event_progress(owner_id, event_key, event_year, quest_key, evidence_kind, evidence_id, game_day)
  select p_owner, v_key, v_year, q.quest_key, 'activity', a.id::text,
    public.quest_game_day(case when a.recorded_on is not null then (a.recorded_on::timestamp + time '12:00') at time zone 'America/Chicago' else a.created_at end, 'America/Chicago')
  from public.season_event_quests q
  join public.companion_activities a on a.subject_id = p_owner and a.voided_at is null
    and public.companion_title_key(a.title) = public.companion_title_key(q.title)
  where q.event_key = v_key and q.role = 'izzy_activity'
    and (case when a.recorded_on is not null then (a.recorded_on::timestamp + time '12:00') at time zone 'America/Chicago' else a.created_at end) <@ v_window
  on conflict do nothing;

  insert into public.season_event_progress(owner_id, event_key, event_year, quest_key, evidence_kind, evidence_id, game_day)
  select member.user_id, v_key, v_year, q.quest_key, 'couple', aw.id::text, public.quest_game_day(aw.created_at, 'America/Chicago')
  from public.season_event_quests q
  join public.couple_quests cq on cq.title_key = public.couple_title_key(q.title)
  join public.couple_quest_awards aw on aw.quest_id = cq.id and aw.created_at <@ v_window
  join public.companion_bonds b on b.id = aw.bond_id
  join lateral (values (b.inviter_id), (b.companion_id)) as member(user_id) on member.user_id is not null
  where q.event_key = v_key and q.role = 'couple'
  on conflict do nothing;

  for v_who in
    select owner_id
    from public.season_event_progress
    where event_key = v_key and event_year = v_year
    group by owner_id
    having count(*) >= 3
  loop
    insert into public.season_event_awards(owner_id, event_key, event_year, cosmetic_id)
    values (v_who, v_key, v_year, v_cosmetic)
    on conflict do nothing;
    if exists (select 1 from public.companion_bonds where status = 'active' and companion_id = v_who) then
      insert into public.companion_owned_cosmetics(owner_id, cosmetic_id)
      values (v_who, v_cosmetic)
      on conflict do nothing;
    else
      insert into public.adventurer_event_owned(user_id, cosmetic_id)
      values (v_who, v_cosmetic)
      on conflict do nothing;
    end if;
  end loop;
end $$;
revoke all on function public._season_event_sync(uuid, timestamptz) from public, anon, authenticated, service_role;

create function public.season_event_sync()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare u uuid := auth.uid();
begin
  if u is null then raise exception 'Sign-in required'; end if;
  perform public._season_event_sync(u, pg_catalog.now());
end $$;
revoke all on function public.season_event_sync() from public, anon;
grant execute on function public.season_event_sync() to authenticated;

create function public.season_event_board()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  u uuid := auth.uid();
  v_key text;
  v_year integer;
  v_izzy boolean;
begin
  if u is null then raise exception 'Sign-in required'; end if;
  perform public._season_event_sync(u, pg_catalog.now());
  select c.event_key, c.event_year into v_key, v_year from public.season_event_current(pg_catalog.now()) c;
  v_izzy := exists (select 1 from public.companion_bonds where status = 'active' and companion_id = u);
  return jsonb_build_object(
    'event', (
      select jsonb_build_object(
        'key', e.event_key, 'name', e.name, 'theme', e.theme, 'year', v_year,
        'startsAt', lower(public.season_event_window(e.event_key, v_year)),
        'endsAt', upper(public.season_event_window(e.event_key, v_year))
      )
      from public.season_events e where e.event_key = v_key
    ),
    'quests', coalesce((
      select jsonb_agg(jsonb_build_object(
        'key', q.quest_key, 'title', q.title, 'flavor', q.flavor, 'role', q.role,
        'done', p.quest_key is not null, 'doneOn', p.game_day
      ) order by q.ord)
      from public.season_event_quests q
      left join public.season_event_progress p
        on p.quest_key = q.quest_key and p.owner_id = u and p.event_key = v_key and p.event_year = v_year
      where q.event_key = v_key and (
        (v_izzy and q.role in ('izzy_own', 'izzy_activity', 'couple'))
        or (not v_izzy and q.role in ('connor_solo', 'couple'))
      )
    ), '[]'::jsonb),
    'done', coalesce((select count(*) from public.season_event_progress where owner_id = u and event_key = v_key and event_year = v_year), 0),
    'needed', 3,
    'reward', (
      select jsonb_build_object(
        'id', c.id, 'label', c.label, 'rarity', c.rarity,
        'owned', exists (
          select 1 from public.companion_owned_cosmetics o where o.owner_id = u and o.cosmetic_id = c.id
          union all
          select 1 from public.adventurer_event_owned o where o.user_id = u and o.cosmetic_id = c.id
        ),
        'artReady', c.art_ready
      )
      from public.companion_cosmetic_catalog c
      join public.season_events e on e.cosmetic_id = c.id
      where e.event_key = v_key
    ),
    'recent', coalesce((
      select jsonb_agg(jsonb_build_object('eventKey', a.event_key, 'year', a.event_year, 'id', a.cosmetic_id, 'label', e.name) order by a.awarded_at desc)
      from public.season_event_awards a
      join public.season_events e on e.event_key = a.event_key
      where a.owner_id = u
    ), '[]'::jsonb)
  );
end $$;
revoke all on function public.season_event_board() from public, anon;
grant execute on function public.season_event_board() to authenticated;

create function public.adventurer_event_wardrobe()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', o.cosmetic_id,
    'label', c.label,
    'fresh', o.celebrated_at is null,
    'rarity', c.rarity,
    'artReady', c.art_ready
  ) order by o.unlocked_at), '[]'::jsonb)
  from public.adventurer_event_owned o
  join public.adventurer_cosmetic_catalog c on c.id = o.cosmetic_id
  where o.user_id = (select auth.uid())
$$;
revoke all on function public.adventurer_event_wardrobe() from public, anon;
grant execute on function public.adventurer_event_wardrobe() to authenticated;

create function public.adventurer_mark_event_seen()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare u uuid := auth.uid();
begin
  if u is null then raise exception 'Sign-in required'; end if;
  update public.adventurer_event_owned set celebrated_at = pg_catalog.now()
  where user_id = u and celebrated_at is null;
end $$;
revoke all on function public.adventurer_mark_event_seen() from public, anon;
grant execute on function public.adventurer_mark_event_seen() to authenticated;
