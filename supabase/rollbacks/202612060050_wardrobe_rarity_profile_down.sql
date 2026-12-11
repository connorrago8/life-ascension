-- Reverse rarity labels and the profile pin. Restores the stacking payload.

drop function if exists public.companion_partner_wardrobe();
drop function if exists public.companion_set_favorite(text);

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

drop trigger if exists companion_rarity_fixed on public.companion_cosmetic_catalog;
drop trigger if exists adventurer_rarity_fixed on public.adventurer_cosmetic_catalog;
drop function if exists public.cosmetic_rarity_fixed();
drop table if exists public.companion_profile_prefs;
alter table public.companion_cosmetic_catalog drop column if exists rarity;
alter table public.adventurer_cosmetic_catalog drop column if exists rarity;
