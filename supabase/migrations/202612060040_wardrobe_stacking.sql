-- TEST only. Wear slots stack. Legacy slot, ids, labels, and unlock levels stay.
-- Reverse with supabase/rollbacks/202612060040_wardrobe_stacking_down.sql.

create table public.cosmetic_wear_slots (
  wear_slot text primary key,
  label text not null,
  max_worn smallint not null default 1 check (max_worn between 1 and 8),
  layer_index smallint not null
);
alter table public.cosmetic_wear_slots enable row level security;
create policy cosmetic_wear_slots_read on public.cosmetic_wear_slots
  for select to authenticated using (true);
revoke all on public.cosmetic_wear_slots from public, anon, authenticated;
grant select on public.cosmetic_wear_slots to authenticated;

insert into public.cosmetic_wear_slots(wear_slot, label, max_worn, layer_index) values
  ('aura', 'Aura', 1, 0),
  ('back', 'Back', 1, 2),
  ('body_tattoo', 'Body tattoo', 5, 5),
  ('legs', 'Legs', 1, 6),
  ('feet', 'Feet', 1, 7),
  ('torso', 'Torso', 1, 8),
  ('outerwear', 'Outerwear', 1, 9),
  ('neckwear', 'Neckwear', 1, 9),
  ('armor', 'Armor', 1, 10),
  ('utility', 'Utility', 1, 10),
  ('hands', 'Hands', 1, 11),
  ('accessory', 'Accessory', 1, 11),
  ('face_jewelry', 'Face jewelry', 1, 12),
  ('eyes', 'Eyes', 1, 12),
  ('hair', 'Hair', 1, 13),
  ('headwear', 'Headwear', 1, 14),
  ('held', 'Held', 1, 15),
  ('companion_effect', 'Companion', 1, 16);

alter table public.companion_cosmetic_catalog
  add column wear_slot text references public.cosmetic_wear_slots(wear_slot),
  add column layer_role text not null default 'item' check (layer_role in ('item', 'full_outfit'));
alter table public.adventurer_cosmetic_catalog
  add column wear_slot text references public.cosmetic_wear_slots(wear_slot),
  add column layer_role text not null default 'item' check (layer_role in ('item', 'full_outfit'));

update public.companion_cosmetic_catalog set
  wear_slot = case unlock_level
    when 2 then 'hands' when 4 then 'face_jewelry' when 6 then 'legs' when 8 then 'torso'
    when 10 then 'outerwear' when 12 then 'body_tattoo' when 14 then 'feet' when 16 then 'headwear'
    when 18 then 'hair' when 20 then 'body_tattoo' when 22 then 'utility' when 24 then 'eyes'
    when 26 then 'outerwear' when 28 then 'body_tattoo' when 30 then 'headwear' when 32 then 'held'
    when 34 then 'torso' when 36 then 'body_tattoo' when 38 then 'back' when 40 then 'companion_effect'
    when 42 then 'armor' when 44 then 'body_tattoo' when 46 then 'hair' when 48 then 'aura'
    when 50 then 'torso' else wear_slot end,
  layer_role = case when grant_kind = 'level' and unlock_level = 50 then 'full_outfit' else 'item' end
where grant_kind = 'level';

update public.companion_cosmetic_catalog set wear_slot = 'accessory', layer_role = 'item' where id = 'neon-yoga-wrap';
update public.companion_cosmetic_catalog set wear_slot = 'companion_effect', layer_role = 'item' where id = 'rune-cleaning-drone';

update public.adventurer_cosmetic_catalog set
  wear_slot = case unlock_level
    when 2 then 'hands' when 4 then 'face_jewelry' when 6 then 'legs' when 8 then 'torso'
    when 10 then 'outerwear' when 12 then 'body_tattoo' when 14 then 'feet' when 16 then 'headwear'
    when 18 then 'hair' when 20 then 'body_tattoo' when 22 then 'utility' when 24 then 'eyes'
    when 26 then 'outerwear' when 28 then 'body_tattoo' when 30 then 'headwear' when 32 then 'held'
    when 34 then 'torso' when 36 then 'body_tattoo' when 38 then 'back' when 40 then 'companion_effect'
    when 42 then 'armor' when 44 then 'body_tattoo' when 46 then 'hair' when 48 then 'aura'
    when 50 then 'torso' else wear_slot end,
  layer_role = case when unlock_level = 50 then 'full_outfit' else 'item' end
where unlock_level >= 2;

do $$ begin
  if exists (
    select 1 from public.companion_cosmetic_catalog
    where wear_slot is null and grant_kind is distinct from 'event'
  ) then
    raise exception 'companion wear_slot backfill missed a row';
  end if;
  if exists (
    select 1 from public.adventurer_cosmetic_catalog
    where wear_slot is null and unlock_level >= 2
  ) then
    raise exception 'adventurer wear_slot backfill missed a row';
  end if;
  if not exists (select 1 from public.companion_cosmetic_catalog where wear_slot is null)
     and not exists (select 1 from public.adventurer_cosmetic_catalog where wear_slot is null) then
    alter table public.companion_cosmetic_catalog alter column wear_slot set not null;
    alter table public.adventurer_cosmetic_catalog alter column wear_slot set not null;
  end if;
end $$;

create table public.cosmetic_stack_conflicts (
  owner_kind text not null check (owner_kind in ('companion', 'adventurer')),
  a text not null,
  b text not null,
  primary key (owner_kind, a, b),
  check (a < b)
);
alter table public.cosmetic_stack_conflicts enable row level security;
create policy cosmetic_stack_conflicts_read on public.cosmetic_stack_conflicts
  for select to authenticated using (true);
revoke all on public.cosmetic_stack_conflicts from public, anon, authenticated;
grant select on public.cosmetic_stack_conflicts to authenticated;

-- Generated from art/izzy-v1/qa/stack-conflicts.json by art/izzy-v1/tools/stack_check.py.
-- Connor rows mirror those pairs by unlock level (L12, L20, L28, L36, L44).
insert into public.cosmetic_stack_conflicts(owner_kind, a, b) values
  ('companion', 'arm-sleeve-tattoo', 'back-tattoo'),
  ('companion', 'arm-sleeve-tattoo', 'wrist-tattoo'),
  ('companion', 'hand-tattoos', 'wrist-tattoo'),
  ('adventurer', 'ember-circlet', 'neon-trim-cloak'),
  ('adventurer', 'ember-circlet', 'rune-belt'),
  ('adventurer', 'longcoat', 'rune-belt');

alter table public.companion_worn_cosmetics add column wear_slot text references public.cosmetic_wear_slots(wear_slot);
update public.companion_worn_cosmetics w
set wear_slot = c.wear_slot
from public.companion_cosmetic_catalog c
where c.id = w.cosmetic_id;
alter table public.adventurer_worn add column wear_slot text references public.cosmetic_wear_slots(wear_slot);
update public.adventurer_worn w
set wear_slot = c.wear_slot
from public.adventurer_cosmetic_catalog c
where c.id = w.cosmetic_id;

do $$ begin
  if exists (
    select 1 from public.companion_worn_cosmetics w
    join public.cosmetic_wear_slots s on s.wear_slot = w.wear_slot
    where s.max_worn = 1
    group by w.owner_id, w.wear_slot
    having count(*) > 1
  ) then
    raise exception 'companion wear backfill exceeds max_worn';
  end if;
  if exists (
    select 1 from public.adventurer_worn w
    join public.cosmetic_wear_slots s on s.wear_slot = w.wear_slot
    where s.max_worn = 1
    group by w.user_id, w.wear_slot
    having count(*) > 1
  ) then
    raise exception 'adventurer wear backfill exceeds max_worn';
  end if;
end $$;

alter table public.companion_worn_cosmetics alter column wear_slot set not null;
alter table public.adventurer_worn alter column wear_slot set not null;
alter table public.companion_worn_cosmetics drop constraint companion_worn_cosmetics_pkey;
alter table public.companion_worn_cosmetics add primary key (owner_id, cosmetic_id);
alter table public.adventurer_worn drop constraint adventurer_worn_pkey;
alter table public.adventurer_worn add primary key (user_id, cosmetic_id);

create function public.cosmetic_worn_slot_guard()
returns trigger
language plpgsql
set search_path = ''
as $$
declare v_max smallint;
begin
  select max_worn into v_max from public.cosmetic_wear_slots where wear_slot = new.wear_slot;
  if v_max is null then raise exception 'Slot full'; end if;
  if tg_table_name = 'companion_worn_cosmetics' then
    if (select count(*) from public.companion_worn_cosmetics
        where owner_id = new.owner_id and wear_slot = new.wear_slot and cosmetic_id <> new.cosmetic_id) >= v_max then
      raise exception 'Slot full';
    end if;
  else
    if (select count(*) from public.adventurer_worn
        where user_id = new.user_id and wear_slot = new.wear_slot and cosmetic_id <> new.cosmetic_id) >= v_max then
      raise exception 'Slot full';
    end if;
  end if;
  return new;
end $$;

create trigger companion_worn_slot_guard
  before insert on public.companion_worn_cosmetics
  for each row execute function public.cosmetic_worn_slot_guard();
create trigger adventurer_worn_slot_guard
  before insert on public.adventurer_worn
  for each row execute function public.cosmetic_worn_slot_guard();

create or replace function public._companion_wardrobe_payload(p_owner uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'level', public.companion_level_for_xp(public._companion_lifetime_xp(p_owner)),
    'xp', public._companion_lifetime_xp(p_owner),
    'xpForNext', 5 * (public.companion_level_for_xp(public._companion_lifetime_xp(p_owner)) + 1),
    'items', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', c.id,
        'label', c.label,
        'description', c.description,
        'slot', c.slot,
        'unlockLevel', c.unlock_level,
        'grantKind', c.grant_kind,
        'activityKey', r.title_key,
        'activityNeed', r.need_count,
        'owned', o.owner_id is not null,
        'worn', w.owner_id is not null,
        'fresh', o.owner_id is not null and o.celebrated_at is null,
        'wearSlot', c.wear_slot,
        'wearSlotLabel', s.label,
        'layerRole', c.layer_role,
        'conflicts', coalesce((
          select jsonb_agg(other.cosmetic_id order by other.cosmetic_id)
          from public.companion_worn_cosmetics other
          where other.owner_id = p_owner and other.cosmetic_id <> c.id and (
            (s.max_worn = 1 and other.wear_slot = c.wear_slot)
            or exists (
              select 1 from public.cosmetic_stack_conflicts k
              where k.owner_kind = 'companion'
                and ((k.a = c.id and k.b = other.cosmetic_id) or (k.b = c.id and k.a = other.cosmetic_id))
            )
          )
        ), '[]'::jsonb),
        'replaces', (
          select other.cosmetic_id
          from public.companion_worn_cosmetics other
          where other.owner_id = p_owner and other.cosmetic_id <> c.id and (
            (s.max_worn = 1 and other.wear_slot = c.wear_slot)
            or exists (
              select 1 from public.cosmetic_stack_conflicts k
              where k.owner_kind = 'companion'
                and ((k.a = c.id and k.b = other.cosmetic_id) or (k.b = c.id and k.a = other.cosmetic_id))
            )
          )
          order by other.cosmetic_id
          limit 1
        )
      ) order by c.unlock_level, c.sort_order)
      from public.companion_cosmetic_catalog c
      join public.cosmetic_wear_slots s on s.wear_slot = c.wear_slot
      left join public.companion_owned_cosmetics o
        on o.cosmetic_id = c.id and o.owner_id = p_owner
      left join public.companion_worn_cosmetics w
        on w.cosmetic_id = c.id and w.owner_id = p_owner
      left join public.companion_activity_rewards r on r.cosmetic_id = c.id
    ), '[]'::jsonb)
  )
$$;
revoke all on function public._companion_wardrobe_payload(uuid) from public, anon, authenticated, service_role;

create or replace function public.companion_wear_cosmetic(p_id text, p_wear boolean)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  u uuid := auth.uid();
  v_slot text;
  v_wear text;
  v_max smallint;
  v_blocked boolean := false;
  v_replaced text[];
begin
  if u is null then raise exception 'Sign-in required'; end if;
  if p_wear is null then raise exception 'Unsupported cosmetic'; end if;
  if not exists (
    select 1 from public.companion_bonds where status = 'active' and companion_id = u
  ) then
    raise exception 'Companion connection required';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext('companion:' || u::text));
  perform public._companion_grant_unlocked(u);
  select slot, wear_slot into v_slot, v_wear from public.companion_cosmetic_catalog where id = p_id;
  if v_slot is null or v_wear is null then raise exception 'Unsupported cosmetic'; end if;
  if not exists (
    select 1 from public.companion_owned_cosmetics where owner_id = u and cosmetic_id = p_id
  ) then
    raise exception 'Cosmetic not owned';
  end if;
  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'companion_cosmetic_catalog' and column_name = 'art_ready'
  ) then
    execute 'select grant_kind = ''event'' and art_ready is not true from public.companion_cosmetic_catalog where id = $1'
      into v_blocked using p_id;
    if v_blocked then raise exception 'Art not ready'; end if;
  end if;
  if p_wear then
    select max_worn into v_max from public.cosmetic_wear_slots where wear_slot = v_wear;
    select coalesce(array_agg(w.cosmetic_id), '{}') into v_replaced
    from public.companion_worn_cosmetics w
    where w.owner_id = u and w.cosmetic_id <> p_id and (
      (v_max = 1 and w.wear_slot = v_wear)
      or exists (
        select 1 from public.cosmetic_stack_conflicts k
        where k.owner_kind = 'companion'
          and ((k.a = p_id and k.b = w.cosmetic_id) or (k.b = p_id and k.a = w.cosmetic_id))
      )
    );
    delete from public.companion_worn_cosmetics
      where owner_id = u and cosmetic_id = any(v_replaced);
    insert into public.companion_worn_cosmetics(owner_id, slot, cosmetic_id, wear_slot)
      values (u, v_slot, p_id, v_wear)
      on conflict (owner_id, cosmetic_id) do update
        set worn_at = pg_catalog.now(), slot = excluded.slot, wear_slot = excluded.wear_slot;
  else
    delete from public.companion_worn_cosmetics
      where owner_id = u and cosmetic_id = p_id;
  end if;
  return public._companion_wardrobe_payload(u);
end $$;
revoke all on function public.companion_wear_cosmetic(text, boolean) from public, anon;
grant execute on function public.companion_wear_cosmetic(text, boolean) to authenticated;

create or replace function public.adventurer_set_worn(p_id text, p_wear boolean)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare
  u uuid := auth.uid();
  cat public.adventurer_cosmetic_catalog%rowtype;
  lvl integer;
  v_max smallint;
  v_kind text;
  v_ready boolean;
  v_replaced text[] := '{}';
begin
  if u is null then raise exception 'Sign-in required'; end if;
  select * into cat from public.adventurer_cosmetic_catalog where id = p_id;
  if not found then raise exception 'Unknown cosmetic'; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext('adventurer:' || u::text));
  select public.level_for_xp(coalesce(public.get_lifetime_xp(), 0)) into lvl;
  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'adventurer_cosmetic_catalog' and column_name = 'grant_kind'
  ) then
    execute 'select grant_kind from public.adventurer_cosmetic_catalog where id = $1' into v_kind using p_id;
    if v_kind = 'event' then
      if to_regclass('public.adventurer_event_owned') is null or not exists (
        select 1 from public.adventurer_event_owned where user_id = u and cosmetic_id = p_id
      ) then
        raise exception 'Locked';
      end if;
      if exists (
        select 1 from information_schema.columns
        where table_schema = 'public' and table_name = 'adventurer_cosmetic_catalog' and column_name = 'art_ready'
      ) then
        execute 'select art_ready from public.adventurer_cosmetic_catalog where id = $1' into v_ready using p_id;
        if v_ready is not true then raise exception 'Art not ready'; end if;
      end if;
    elsif p_wear and cat.unlock_level > lvl then
      raise exception 'Locked';
    end if;
  elsif p_wear and cat.unlock_level > lvl then
    raise exception 'Locked';
  end if;
  if p_wear then
    select max_worn into v_max from public.cosmetic_wear_slots where wear_slot = cat.wear_slot;
    select coalesce(array_agg(w.cosmetic_id), '{}') into v_replaced
    from public.adventurer_worn w
    where w.user_id = u and w.cosmetic_id <> p_id and (
      (v_max = 1 and w.wear_slot = cat.wear_slot)
      or exists (
        select 1 from public.cosmetic_stack_conflicts k
        where k.owner_kind = 'adventurer'
          and ((k.a = p_id and k.b = w.cosmetic_id) or (k.b = p_id and k.a = w.cosmetic_id))
      )
    );
    delete from public.adventurer_worn where user_id = u and cosmetic_id = any(v_replaced);
    insert into public.adventurer_worn(user_id, cosmetic_id, slot, wear_slot)
      values (u, p_id, cat.slot, cat.wear_slot)
      on conflict (user_id, cosmetic_id) do update
        set worn_at = pg_catalog.now(), slot = excluded.slot, wear_slot = excluded.wear_slot;
  else
    delete from public.adventurer_worn where user_id = u and cosmetic_id = p_id;
  end if;
  return jsonb_build_object('ok', true, 'id', p_id, 'wear', p_wear, 'replaced', to_jsonb(v_replaced));
end $$;
revoke all on function public.adventurer_set_worn(text, boolean) from public, anon;
grant execute on function public.adventurer_set_worn(text, boolean) to authenticated;
