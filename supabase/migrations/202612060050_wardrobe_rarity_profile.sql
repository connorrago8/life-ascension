-- TEST only. Rarity is a fixed label. It does not change XP or unlocks.
-- Reverse with supabase/rollbacks/202612060050_wardrobe_rarity_profile_down.sql.

alter table public.companion_cosmetic_catalog
  add column rarity text check (rarity in ('common', 'rare', 'epic', 'legendary'));
alter table public.adventurer_cosmetic_catalog
  add column rarity text check (rarity in ('common', 'rare', 'epic', 'legendary'));

update public.companion_cosmetic_catalog set rarity = case
  when grant_kind = 'activity' then 'rare'
  when unlock_level <= 10 then 'common'
  when unlock_level <= 24 then 'rare'
  when unlock_level <= 40 then 'epic'
  else 'legendary' end
where grant_kind in ('level', 'activity');
update public.adventurer_cosmetic_catalog set rarity = case
  when unlock_level <= 10 then 'common'
  when unlock_level <= 24 then 'rare'
  when unlock_level <= 40 then 'epic'
  else 'legendary' end
where unlock_level >= 2;

alter table public.companion_cosmetic_catalog alter column rarity set default 'common';
alter table public.adventurer_cosmetic_catalog alter column rarity set default 'common';
do $$ begin
  if not exists (select 1 from public.companion_cosmetic_catalog where rarity is null)
     and not exists (select 1 from public.adventurer_cosmetic_catalog where rarity is null) then
    alter table public.companion_cosmetic_catalog alter column rarity set not null;
    alter table public.adventurer_cosmetic_catalog alter column rarity set not null;
  end if;
end $$;

create function public.cosmetic_rarity_fixed()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.rarity is distinct from old.rarity then
    raise exception 'Rarity is fixed';
  end if;
  return new;
end $$;

create trigger companion_rarity_fixed
  before update of rarity on public.companion_cosmetic_catalog
  for each row execute function public.cosmetic_rarity_fixed();
create trigger adventurer_rarity_fixed
  before update of rarity on public.adventurer_cosmetic_catalog
  for each row execute function public.cosmetic_rarity_fixed();

create table public.companion_profile_prefs (
  owner_id uuid primary key references auth.users(id) on delete cascade,
  favorite_cosmetic_id text null,
  updated_at timestamptz not null default pg_catalog.now()
);
alter table public.companion_profile_prefs enable row level security;
create policy companion_profile_prefs_read on public.companion_profile_prefs
  for select to authenticated using (owner_id = (select auth.uid()));
revoke all on public.companion_profile_prefs from public, anon, authenticated;
grant select on public.companion_profile_prefs to authenticated;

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
    'favoriteId', (select favorite_cosmetic_id from public.companion_profile_prefs where owner_id = p_owner),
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
        'rarity', c.rarity,
        'unlockedAt', o.unlocked_at,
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

create function public.companion_set_favorite(p_id text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare u uuid := auth.uid();
begin
  if u is null then raise exception 'Sign-in required'; end if;
  if not exists (
    select 1 from public.companion_bonds where status = 'active' and companion_id = u
  ) then
    raise exception 'Companion connection required';
  end if;
  if p_id is not null and not exists (
    select 1 from public.companion_owned_cosmetics where owner_id = u and cosmetic_id = p_id
  ) then
    raise exception 'Cosmetic not owned';
  end if;
  insert into public.companion_profile_prefs(owner_id, favorite_cosmetic_id)
  values (u, p_id)
  on conflict (owner_id) do update
    set favorite_cosmetic_id = excluded.favorite_cosmetic_id, updated_at = pg_catalog.now();
  return p_id;
end $$;
revoke all on function public.companion_set_favorite(text) from public, anon;
grant execute on function public.companion_set_favorite(text) to authenticated;

create function public.companion_partner_wardrobe()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  u uuid := auth.uid();
  v_companion uuid;
begin
  if u is null then raise exception 'Sign-in required'; end if;
  select companion_id into v_companion from public.companion_bonds
  where status = 'active' and u in (inviter_id, companion_id);
  if v_companion is null then raise exception 'Companion connection required'; end if;
  return public._companion_wardrobe_payload(v_companion);
end $$;
revoke all on function public.companion_partner_wardrobe() from public, anon;
grant execute on function public.companion_partner_wardrobe() to authenticated;
