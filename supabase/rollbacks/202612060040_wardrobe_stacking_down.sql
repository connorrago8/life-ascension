-- Reverse wardrobe stacking. Keeps the newest worn row per legacy slot.

drop trigger if exists companion_worn_slot_guard on public.companion_worn_cosmetics;
drop trigger if exists adventurer_worn_slot_guard on public.adventurer_worn;
drop function if exists public.cosmetic_worn_slot_guard();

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
        'fresh', o.owner_id is not null and o.celebrated_at is null
      ) order by c.unlock_level, c.sort_order)
      from public.companion_cosmetic_catalog c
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
declare u uuid := auth.uid(); v_slot text;
begin
  if u is null then raise exception 'Sign-in required'; end if;
  if p_wear is null then raise exception 'Unsupported cosmetic'; end if;
  if not exists (
    select 1 from public.companion_bonds where status = 'active' and companion_id = u
  ) then
    raise exception 'Companion connection required';
  end if;
  perform public._companion_grant_unlocked(u);
  select slot into v_slot from public.companion_cosmetic_catalog where id = p_id;
  if v_slot is null then raise exception 'Unsupported cosmetic'; end if;
  if not exists (
    select 1 from public.companion_owned_cosmetics where owner_id = u and cosmetic_id = p_id
  ) then
    raise exception 'Cosmetic not owned';
  end if;
  if p_wear then
    insert into public.companion_worn_cosmetics(owner_id, slot, cosmetic_id)
      values (u, v_slot, p_id)
      on conflict (owner_id, slot) do update
        set cosmetic_id = excluded.cosmetic_id, worn_at = pg_catalog.now();
  else
    delete from public.companion_worn_cosmetics
      where owner_id = u and cosmetic_id = p_id;
  end if;
  return public._companion_wardrobe_payload(u);
end $$;
revoke all on function public.companion_wear_cosmetic(text, boolean) from public, anon;
grant execute on function public.companion_wear_cosmetic(text, boolean) to authenticated;

delete from public.companion_worn_cosmetics a
using public.companion_worn_cosmetics b
where a.owner_id = b.owner_id and a.slot = b.slot
  and (a.worn_at < b.worn_at or (a.worn_at = b.worn_at and a.cosmetic_id > b.cosmetic_id));
delete from public.adventurer_worn a
using public.adventurer_worn b
where a.user_id = b.user_id and a.slot = b.slot
  and (a.worn_at < b.worn_at or (a.worn_at = b.worn_at and a.cosmetic_id > b.cosmetic_id));

alter table public.companion_worn_cosmetics drop constraint companion_worn_cosmetics_pkey;
alter table public.companion_worn_cosmetics drop column wear_slot;
alter table public.companion_worn_cosmetics add primary key (owner_id, slot);
alter table public.adventurer_worn drop constraint adventurer_worn_pkey;
alter table public.adventurer_worn drop column wear_slot;
alter table public.adventurer_worn add primary key (user_id, slot);

alter table public.companion_cosmetic_catalog drop column layer_role;
alter table public.companion_cosmetic_catalog drop column wear_slot;
alter table public.adventurer_cosmetic_catalog drop column layer_role;
alter table public.adventurer_cosmetic_catalog drop column wear_slot;

drop table public.cosmetic_stack_conflicts;
drop table public.cosmetic_wear_slots;

create or replace function public.adventurer_set_worn(p_id text, p_wear boolean)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare
  u uuid := auth.uid();
  cat public.adventurer_cosmetic_catalog%rowtype;
  lvl integer;
begin
  if u is null then raise exception 'Sign-in required'; end if;
  select * into cat from public.adventurer_cosmetic_catalog where id = p_id;
  if not found then raise exception 'Unknown cosmetic'; end if;
  select public.level_for_xp(coalesce(public.get_lifetime_xp(), 0)) into lvl;
  if p_wear and cat.unlock_level > lvl then raise exception 'Locked'; end if;
  if p_wear then
    insert into public.adventurer_worn(user_id, cosmetic_id, slot)
      values (u, p_id, cat.slot)
      on conflict (user_id, slot) do update set cosmetic_id = excluded.cosmetic_id, worn_at = now();
  else
    delete from public.adventurer_worn where user_id = u and cosmetic_id = p_id;
  end if;
  return jsonb_build_object('ok', true, 'id', p_id, 'wear', p_wear);
end $$;
revoke all on function public.adventurer_set_worn(text, boolean) from public, anon;
grant execute on function public.adventurer_set_worn(text, boolean) to authenticated;
