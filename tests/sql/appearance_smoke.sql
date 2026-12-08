-- Character creator. Disposable database only. Pays nothing.
\set ON_ERROR_STOP on

do $$
declare
  hero uuid := '00000000-0000-0000-0000-00000000f821';
  partner uuid := '00000000-0000-0000-0000-00000000f822';
  stranger uuid := '00000000-0000-0000-0000-00000000f823';
  saved jsonb;
  xp_rows integer;
  cxp_rows integer;
  owned integer;
  worn integer;
  shields integer;
begin
  insert into auth.users(id) values (hero), (partner), (stranger);
  insert into public.companion_bonds(inviter_id, companion_id, status, token_hash, expires_at, accepted_at)
  values (hero, partner, 'active', 'appearance-f821', now() + interval '2 days', now());
  select count(*) into xp_rows from public.xp_ledger;
  select count(*) into cxp_rows from public.companion_xp_ledger;
  select count(*) into owned from public.companion_owned_cosmetics;
  select count(*) into worn from public.companion_worn_cosmetics;
  select count(*) into shields from public.streak_shields;

  perform set_config('request.jwt.claim.sub', hero::text, true);
  execute 'set local role authenticated';
  saved := public.appearance_get();
  assert (saved->>'revision')::int = 0, saved->>'revision';
  assert (saved->>'completed')::boolean = false, 'not completed';
  assert saved->'appearance'->>'skin' = 'legacy_original';
  begin
    perform public.appearance_save('{"body":"slim","skin":"legacy_original","hair_cut":"legacy_original","hair_color":"legacy_original","eye_shape":"legacy_original","iris":"legacy_original","face":"legacy_original","brow":"legacy_original","nose":"legacy_original","mouth":"legacy_original","outfit":"legacy_original"}'::jsonb, 0);
    raise exception 'unready style saved';
  exception when others then
    if sqlerrm <> 'That style isn''t ready on this device. Choose another or try again.' then raise; end if;
  end;
  saved := public.appearance_save('{"body":"legacy_original","skin":"porcelain_neutral","hair_cut":"legacy_original","hair_color":"black","eye_shape":"legacy_original","iris":"brown","face":"legacy_original","brow":"legacy_original","nose":"legacy_original","mouth":"legacy_original","outfit":"legacy_original"}'::jsonb, 0);
  assert (saved->>'revision')::int = 1, 'first save';
  assert (saved->>'completed')::boolean, 'completed';
  begin
    perform public.appearance_save(saved->'appearance', 0);
    raise exception 'stale revision saved';
  exception when others then
    if sqlerrm <> 'Appearance changed elsewhere' then raise; end if;
  end;
  saved := public.appearance_save(jsonb_set(saved->'appearance', '{skin}', '"light_warm"'), 1);
  assert (saved->>'revision')::int = 2, 'refine';
  assert (saved->>'completed')::boolean, 'still completed';
  execute 'reset role';

  perform set_config('request.jwt.claim.sub', partner::text, true);
  execute 'set local role authenticated';
  assert (public.appearance_partner()->>'skin') = 'light_warm', 'partner sees the look';
  saved := public.appearance_get();
  assert (saved->>'revision')::int = 0, 'Izzy has her own revision';
  saved := public.appearance_save(jsonb_set(saved->'appearance', '{iris}', '"green"'), (saved->>'revision')::int);
  assert (saved->>'revision')::int = 1 and saved->'appearance'->>'iris' = 'green', 'Izzy first save';
  saved := public.appearance_save(jsonb_set(saved->'appearance', '{hair_color}', '"auburn"'), (saved->>'revision')::int);
  assert (saved->>'revision')::int = 2 and saved->'appearance'->>'hair_color' = 'auburn', 'Izzy edit saves with her own revision';
  assert (public.appearance_partner()->>'skin') = 'light_warm', 'Connor unchanged';
  execute 'reset role';
  perform set_config('request.jwt.claim.sub', stranger::text, true);
  execute 'set local role authenticated';
  begin
    perform public.appearance_partner();
    raise exception 'stranger read a partner';
  exception when others then
    if sqlerrm <> 'Companion connection required' then raise; end if;
  end;
  begin
    insert into public.character_appearance(user_id) values (stranger);
    raise exception 'direct write worked';
  exception when insufficient_privilege then
    null;
  end;
  execute 'reset role';

  assert (select count(*) from public.xp_ledger) = xp_rows;
  assert (select count(*) from public.companion_xp_ledger) = cxp_rows;
  assert (select count(*) from public.companion_owned_cosmetics) = owned;
  assert (select count(*) from public.companion_worn_cosmetics) = worn;
  assert (select count(*) from public.streak_shields) = shields;
end $$;

\ir ../../supabase/rollbacks/202612060070_character_appearance_down.sql
\ir ../../supabase/migrations/202612060070_character_appearance.sql

select 'appearance smoke passed' as result;
