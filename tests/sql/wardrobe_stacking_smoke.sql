-- Wardrobe stacking. Disposable database only. Migration is already applied by the runner.
\set ON_ERROR_STOP on
\ir ../../supabase/rollbacks/202612060040_wardrobe_stacking_down.sql

insert into auth.users(id) values
  ('00000000-0000-0000-0000-00000000f601'),
  ('00000000-0000-0000-0000-00000000f602'),
  ('00000000-0000-0000-0000-00000000f603');

insert into public.companion_bonds(inviter_id, companion_id, status, token_hash, expires_at, accepted_at)
values (
  '00000000-0000-0000-0000-00000000f602',
  '00000000-0000-0000-0000-00000000f601',
  'active',
  'stack-f601',
  now() + interval '2 days',
  now()
);

insert into public.companion_xp_ledger(owner_id, bond_id, amount, source_key, reason)
select u.owner_id, b.id, 7000, 'stack-' || u.owner_id::text, 'couple_quest'
from public.companion_bonds b
join (values
  ('00000000-0000-0000-0000-00000000f601'::uuid),
  ('00000000-0000-0000-0000-00000000f602'::uuid)
) as u(owner_id) on true
where b.token_hash = 'stack-f601';

insert into public.companion_owned_cosmetics(owner_id, cosmetic_id)
select '00000000-0000-0000-0000-00000000f601', id from public.companion_cosmetic_catalog;

insert into public.companion_worn_cosmetics(owner_id, slot, cosmetic_id)
select '00000000-0000-0000-0000-00000000f601', slot, id
from (
  select distinct on (slot) slot, id
  from public.companion_cosmetic_catalog
  where grant_kind is distinct from 'event'
  order by slot, unlock_level, id
) one;

insert into public.adventurer_worn(user_id, slot, cosmetic_id)
select '00000000-0000-0000-0000-00000000f602', slot, id
from (
  select distinct on (slot) slot, id
  from public.adventurer_cosmetic_catalog
  where unlock_level >= 2
  order by slot, unlock_level, id
) one;

\ir ../../supabase/migrations/202612060040_wardrobe_stacking.sql

do $$
declare
  izzy uuid := '00000000-0000-0000-0000-00000000f601';
  connor uuid := '00000000-0000-0000-0000-00000000f602';
  stranger uuid := '00000000-0000-0000-0000-00000000f603';
  owned_before integer;
  worn_before integer;
  xp_rows integer;
  cxp_rows integer;
  xp_rows_after integer;
  cxp_rows_after integer;
  worn_now integer;
begin
  assert public.companion_level_for_xp(public._companion_lifetime_xp(izzy)) >= 50, 'izzy fixture reaches 50';
  assert public.level_for_xp(public.lifetime_xp_total(connor)) >= 50, 'connor fixture reaches 50';
  assert (select count(*) from public.companion_worn_cosmetics where owner_id = izzy)
    = (select count(distinct slot) from public.companion_cosmetic_catalog where grant_kind is distinct from 'event'), 'legacy worn rows survived';
  assert (select count(*) from public.adventurer_worn where user_id = connor)
    = (select count(distinct slot) from public.adventurer_cosmetic_catalog where unlock_level >= 2), 'connor worn rows survived';
  assert (select count(*) from public.companion_owned_cosmetics where owner_id = izzy)
    = (select count(*) from public.companion_cosmetic_catalog), 'owned rows survived';
  select count(*) into owned_before from public.companion_owned_cosmetics where owner_id = izzy;

  delete from public.companion_worn_cosmetics where owner_id = izzy;
  delete from public.adventurer_worn where user_id = connor;
  select count(*) into xp_rows from public.xp_ledger;
  select count(*) into cxp_rows from public.companion_xp_ledger;

  perform set_config('request.jwt.claim.sub', izzy::text, true);
  execute 'set local role authenticated';
  perform public.companion_wear_cosmetic('nose-ring', true);
  perform public.companion_wear_cosmetic('cyber-visor', true);
  execute 'reset role';
  assert (select count(*) from public.companion_worn_cosmetics where owner_id = izzy and cosmetic_id in ('nose-ring', 'cyber-visor')) = 2,
    'face jewelry and eyes stack';

  perform set_config('request.jwt.claim.sub', izzy::text, true);
  execute 'set local role authenticated';
  perform public.companion_wear_cosmetic('wrist-tattoo', true);
  perform public.companion_wear_cosmetic('neck-tattoo', true);
  perform public.companion_wear_cosmetic('back-tattoo', true);
  execute 'reset role';
  assert (select count(*) from public.companion_worn_cosmetics where owner_id = izzy and cosmetic_id in ('wrist-tattoo', 'neck-tattoo', 'back-tattoo')) = 3,
    'non-overlapping tattoos stack';

  perform set_config('request.jwt.claim.sub', izzy::text, true);
  execute 'set local role authenticated';
  perform public.companion_wear_cosmetic('arm-sleeve-tattoo', true);
  execute 'reset role';
  assert not exists (select 1 from public.companion_worn_cosmetics where owner_id = izzy and cosmetic_id = 'wrist-tattoo'),
    'arm sleeve replaces the wrist tattoo';
  assert exists (select 1 from public.companion_worn_cosmetics where owner_id = izzy and cosmetic_id = 'neck-tattoo'),
    'neck tattoo stays';
  assert exists (select 1 from public.cosmetic_stack_conflicts where owner_kind = 'companion' and a = 'arm-sleeve-tattoo' and b = 'back-tattoo'),
    'generated conflict includes the back tattoo';
  assert not exists (select 1 from public.companion_worn_cosmetics where owner_id = izzy and cosmetic_id = 'back-tattoo'),
    'arm sleeve replaces the back tattoo too';
  assert exists (select 1 from public.companion_worn_cosmetics where owner_id = izzy and cosmetic_id = 'arm-sleeve-tattoo');

  perform set_config('request.jwt.claim.sub', izzy::text, true);
  execute 'set local role authenticated';
  perform public.companion_wear_cosmetic('crop-top', true);
  perform public.companion_wear_cosmetic('armored-corset', true);
  execute 'reset role';
  assert exists (select 1 from public.companion_worn_cosmetics where owner_id = izzy and cosmetic_id = 'armored-corset');
  assert not exists (select 1 from public.companion_worn_cosmetics where owner_id = izzy and cosmetic_id = 'crop-top'),
    'corset replaces the crop top only';
  assert exists (select 1 from public.companion_worn_cosmetics where owner_id = izzy and cosmetic_id = 'nose-ring');

  perform set_config('request.jwt.claim.sub', izzy::text, true);
  execute 'set local role authenticated';
  perform public.companion_wear_cosmetic('cargo-pants', true);
  perform public.companion_wear_cosmetic('combat-boots', true);
  perform public.companion_wear_cosmetic('leather-jacket', true);
  perform public.companion_wear_cosmetic('obsidian-gown', true);
  execute 'reset role';
  assert exists (select 1 from public.companion_worn_cosmetics where owner_id = izzy and cosmetic_id = 'obsidian-gown');
  assert not exists (select 1 from public.companion_worn_cosmetics where owner_id = izzy and cosmetic_id = 'armored-corset');
  assert exists (select 1 from public.companion_worn_cosmetics where owner_id = izzy and cosmetic_id = 'cargo-pants'), 'gown leaves legs';
  assert exists (select 1 from public.companion_worn_cosmetics where owner_id = izzy and cosmetic_id = 'combat-boots'), 'gown leaves boots';
  assert exists (select 1 from public.companion_worn_cosmetics where owner_id = izzy and cosmetic_id = 'leather-jacket'), 'gown leaves the jacket';
  assert exists (select 1 from public.companion_worn_cosmetics where owner_id = izzy and cosmetic_id = 'neck-tattoo'), 'gown leaves tattoos';

  select count(*) into worn_before from public.companion_worn_cosmetics where owner_id = izzy;
  perform set_config('request.jwt.claim.sub', izzy::text, true);
  execute 'set local role authenticated';
  perform public.companion_wear_cosmetic('leather-jacket', false);
  execute 'reset role';
  select count(*) into worn_now from public.companion_worn_cosmetics where owner_id = izzy;
  assert worn_now = worn_before - 1, 'take off removes one row';
  assert (select count(*) from public.companion_owned_cosmetics where owner_id = izzy) = owned_before, 'owned rows stay';

  perform set_config('request.jwt.claim.sub', stranger::text, true);
  execute 'set local role authenticated';
  begin
    perform public.companion_wear_cosmetic('nose-ring', true);
    raise exception 'stranger wore an item';
  exception when others then
    if sqlerrm not in ('Companion connection required', 'Cosmetic not owned', 'Sign-in required') then
      raise;
    end if;
  end;
  execute 'reset role';

  update public.cosmetic_wear_slots set max_worn = 1 where wear_slot = 'body_tattoo';
  begin
    insert into public.companion_worn_cosmetics(owner_id, slot, cosmetic_id, wear_slot)
    values (izzy, 'tattoo', 'hand-tattoos', 'body_tattoo');
    raise exception 'slot full did not fire';
  exception when others then
    if sqlerrm <> 'Slot full' then raise; end if;
  end;
  update public.cosmetic_wear_slots set max_worn = 5 where wear_slot = 'body_tattoo';

  select count(*) into xp_rows_after from public.xp_ledger;
  select count(*) into cxp_rows_after from public.companion_xp_ledger;
  assert xp_rows = xp_rows_after, 'xp ledger unchanged';
  assert cxp_rows = cxp_rows_after, 'companion ledger unchanged';

  perform set_config('request.jwt.claim.sub', connor::text, true);
  execute 'set local role authenticated';
  perform public.adventurer_set_worn('leather-bracers', true);
  perform public.adventurer_set_worn('storm-cape', true);
  execute 'reset role';
  assert (select count(*) from public.adventurer_worn where user_id = connor and cosmetic_id in ('leather-bracers', 'storm-cape')) = 2,
    'connor face jewelry and eyes stack';
end $$;

\ir ../../supabase/rollbacks/202612060040_wardrobe_stacking_down.sql
\ir ../../supabase/migrations/202612060040_wardrobe_stacking.sql

do $$ begin
  assert exists (
    select 1 from pg_catalog.pg_constraint
    where conrelid = 'public.companion_worn_cosmetics'::regclass and contype = 'p'
      and pg_get_constraintdef(oid) like '%owner_id, cosmetic_id%'
  ), 're-run kept the cosmetic primary key';
end $$;

select 'wardrobe stacking smoke passed' as result;
