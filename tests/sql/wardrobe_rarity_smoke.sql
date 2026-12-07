-- Rarity labels and the favorite pin. Disposable database only.
\set ON_ERROR_STOP on

do $$
declare
  izzy uuid := '00000000-0000-0000-0000-00000000f801';
  connor uuid := '00000000-0000-0000-0000-00000000f802';
  stranger uuid := '00000000-0000-0000-0000-00000000f803';
  payload jsonb;
  xp_rows integer;
  cxp_rows integer;
  glove jsonb;
begin
  assert (select count(*) from public.companion_cosmetic_catalog where grant_kind = 'level' and rarity = 'common') = 5, 'izzy common';
  assert (select count(*) from public.companion_cosmetic_catalog where grant_kind = 'level' and rarity = 'rare') = 7, 'izzy rare';
  assert (select count(*) from public.companion_cosmetic_catalog where grant_kind = 'level' and rarity = 'epic') = 8, 'izzy epic';
  assert (select count(*) from public.companion_cosmetic_catalog where grant_kind = 'level' and rarity = 'legendary') = 5, 'izzy legendary';
  assert (select count(*) from public.adventurer_cosmetic_catalog where grant_kind = 'level' and rarity = 'common') = 5, 'connor common';
  assert (select count(*) from public.adventurer_cosmetic_catalog where grant_kind = 'level' and rarity = 'rare') = 7, 'connor rare';
  assert (select count(*) from public.adventurer_cosmetic_catalog where grant_kind = 'level' and rarity = 'epic') = 8, 'connor epic';
  assert (select count(*) from public.adventurer_cosmetic_catalog where grant_kind = 'level' and rarity = 'legendary') = 5, 'connor legendary';
  assert (select rarity from public.companion_cosmetic_catalog where id = 'neon-yoga-wrap') = 'rare';
  begin
    update public.companion_cosmetic_catalog set rarity = 'legendary' where id = 'fingerless-gloves';
    raise exception 'rarity update was allowed';
  exception when others then
    if sqlerrm <> 'Rarity is fixed' then raise; end if;
  end;

  insert into auth.users(id) values (izzy), (connor), (stranger);
  insert into public.companion_bonds(inviter_id, companion_id, status, token_hash, expires_at, accepted_at)
  values (connor, izzy, 'active', 'rarity-f801', now() + interval '2 days', now());
  insert into public.companion_owned_cosmetics(owner_id, cosmetic_id) values (izzy, 'fingerless-gloves');
  select count(*) into xp_rows from public.xp_ledger;
  select count(*) into cxp_rows from public.companion_xp_ledger;

  perform set_config('request.jwt.claim.sub', izzy::text, true);
  execute 'set local role authenticated';
  perform public.companion_set_favorite('fingerless-gloves');
  payload := public.companion_wardrobe();
  execute 'reset role';
  assert payload->>'favoriteId' = 'fingerless-gloves', payload->>'favoriteId';
  select item into glove from jsonb_array_elements(payload->'items') item where item->>'id' = 'fingerless-gloves';
  assert glove->>'rarity' = 'common', glove->>'rarity';
  assert glove ? 'unlockedAt', 'missing unlockedAt';

  perform set_config('request.jwt.claim.sub', izzy::text, true);
  execute 'set local role authenticated';
  begin
    perform public.companion_set_favorite('obsidian-gown');
    raise exception 'unowned favorite was accepted';
  exception when others then
    if sqlerrm <> 'Cosmetic not owned' then raise; end if;
  end;
  perform public.companion_set_favorite(null);
  execute 'reset role';
  assert (select favorite_cosmetic_id from public.companion_profile_prefs where owner_id = izzy) is null, 'favorite did not clear';

  perform set_config('request.jwt.claim.sub', stranger::text, true);
  execute 'set local role authenticated';
  begin
    perform public.companion_set_favorite('fingerless-gloves');
    raise exception 'stranger set a favorite';
  exception when others then
    if sqlerrm <> 'Companion connection required' then raise; end if;
  end;
  execute 'reset role';

  assert (select count(*) from public.xp_ledger) = xp_rows, 'xp ledger changed';
  assert (select count(*) from public.companion_xp_ledger) = cxp_rows, 'companion ledger changed';
end $$;

\ir ../../supabase/rollbacks/202612060050_wardrobe_rarity_profile_down.sql
\ir ../../supabase/migrations/202612060050_wardrobe_rarity_profile.sql

do $$ begin
  assert (select count(*) from public.companion_cosmetic_catalog where rarity = 'common' and grant_kind = 'level') = 5, 're-run common';
end $$;

select 'wardrobe rarity smoke passed' as result;
