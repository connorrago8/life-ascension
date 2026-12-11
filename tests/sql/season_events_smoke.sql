-- Seasonal earn path. Disposable database only. Pays nothing.
\set ON_ERROR_STOP on

do $$
declare
  connor uuid := '00000000-0000-0000-0000-00000000f811';
  izzy uuid := '00000000-0000-0000-0000-00000000f812';
  inside timestamptz := '2026-01-10 18:00:00+00';
  outside timestamptz := '2026-06-10 18:00:00+00';
  next_year timestamptz := '2027-01-10 18:00:00+00';
  bond uuid;
  cq uuid;
  xp_rows integer;
  cxp_rows integer;
  activities integer;
begin
  insert into auth.users(id) values (connor), (izzy);
  insert into public.companion_bonds(inviter_id, companion_id, status, token_hash, expires_at, accepted_at)
  values (connor, izzy, 'active', 'season-f811', now() + interval '2 days', now())
  returning id into bond;
  select count(*) into xp_rows from public.xp_ledger;
  select count(*) into cxp_rows from public.companion_xp_ledger;
  select count(*) into activities from public.companion_activities;
  assert (select count(*) from public.season_event_quests where role = 'couple') = 12, 'twelve couple prompts';

  insert into public.quests(owner_id, title, domain, cadence, scheduled_for, quest_type)
  values (connor, 'Light a quiet corner', 'home', 'once', '2026-01-10', 'scheduled');
  insert into public.quest_instances(owner_id, quest_id, due_date, status, completed_at)
  select connor, id, '2026-01-10', 'completed', inside from public.quests where owner_id = connor and title = 'Light a quiet corner';
  insert into public.quests(owner_id, title, domain, cadence, scheduled_for, quest_type)
  values (connor, 'Take an evening walk', 'home', 'once', '2026-01-10', 'scheduled');
  insert into public.quest_instances(owner_id, quest_id, due_date, status, completed_at)
  select connor, id, '2026-01-10', 'completed', inside from public.quests where owner_id = connor and title = 'Take an evening walk';
  perform public._season_event_sync(connor, inside);
  assert (select count(*) from public.season_event_awards where owner_id = connor) = 0, 'two keys do not award';

  insert into public.quests(owner_id, title, domain, cadence, scheduled_for, quest_type)
  values (connor, 'Choose a warm ritual', 'home', 'once', '2026-01-10', 'scheduled');
  insert into public.quest_instances(owner_id, quest_id, due_date, status, completed_at)
  select connor, id, '2026-01-10', 'completed', inside from public.quests where owner_id = connor and title = 'Choose a warm ritual';
  perform public._season_event_sync(connor, inside);
  assert (select count(*) from public.season_event_awards where owner_id = connor and event_year = 2026) = 1, 'third key awards';
  assert (select count(*) from public.adventurer_event_owned where user_id = connor and cosmetic_id = 'evt-frostbound-lantern') = 1, 'connor owns it';
  assert (select celebrated_at is null from public.adventurer_event_owned where user_id = connor) , 'fresh';
  perform public._season_event_sync(connor, inside);
  assert (select count(*) from public.season_event_awards where owner_id = connor and event_year = 2026) = 1, 'resync is quiet';

  insert into public.quests(owner_id, title, domain, cadence, scheduled_for, quest_type)
  values (connor, 'Practice a skill', 'home', 'once', '2026-06-10', 'scheduled');
  insert into public.quest_instances(owner_id, quest_id, due_date, status, completed_at)
  select connor, id, '2026-06-10', 'completed', outside from public.quests where owner_id = connor and title = 'Practice a skill';
  perform public._season_event_sync(connor, inside);
  assert not exists (
    select 1 from public.season_event_progress where owner_id = connor and quest_key = 'solstice_circuit_1'
  ), 'outside the window';

  insert into public.quest_instances(owner_id, quest_id, due_date, status, completed_at)
  select connor, id, '2026-01-11', 'completed', inside + interval '1 day' from public.quests where owner_id = connor and title = 'Light a quiet corner';
  perform public._season_event_sync(connor, inside);
  assert (select count(*) from public.season_event_progress where owner_id = connor and quest_key = 'frostbound_lanterns_1') = 1, 'same title once';

  insert into public.couple_quests(bond_id, title, cadence, kind, title_key, created_by)
  values (bond, 'Share a lantern-lit conversation', 'once', 'shared', public.couple_title_key('Share a lantern-lit conversation'), connor)
  returning id into cq;
  insert into public.couple_quest_awards(quest_id, period_key, bond_id, personal_quest_id, instance_id, companion_xp, created_at)
  values (cq, '2026-01-10', bond, gen_random_uuid(), gen_random_uuid(), 0, inside);
  perform public._season_event_sync(connor, inside);
  assert exists (select 1 from public.season_event_progress where owner_id = connor and quest_key = 'frostbound_lanterns_5'), 'connor couple credit';
  assert exists (select 1 from public.season_event_progress where owner_id = izzy and quest_key = 'frostbound_lanterns_5'), 'izzy couple credit';

  insert into public.quests(owner_id, title, domain, cadence, scheduled_for, quest_type) values
    (izzy, 'Choose a warm ritual', 'home', 'once', '2026-01-10', 'scheduled'),
    (izzy, 'Map your next step', 'home', 'once', '2026-01-10', 'scheduled');
  insert into public.quest_instances(owner_id, quest_id, due_date, status, completed_at)
  select izzy, id, '2026-01-10', 'completed', inside from public.quests where owner_id = izzy;
  insert into public.companion_activities(bond_id, subject_id, recorded_by, request_id, title, dedupe_key, xp_awarded, recorded_on)
  values (bond, izzy, izzy, gen_random_uuid(), 'Prepare a cozy nook', 'season-cozy', 5, '2026-01-10');
  perform public._season_event_sync(izzy, inside);
  assert (select count(*) from public.season_event_awards where owner_id = izzy) = 1, 'izzy award is her own';
  assert (select count(*) from public.companion_owned_cosmetics where owner_id = izzy and cosmetic_id = 'evt-frostbound-lantern') = 1, 'izzy owns hers';
  assert (select count(*) from public.adventurer_event_owned where user_id = izzy) = 0, 'izzy is not on connor ownership';

  insert into public.quest_instances(owner_id, quest_id, due_date, status, completed_at)
  select connor, id, '2027-01-10', 'completed', next_year
  from public.quests
  where owner_id = connor and title in ('Light a quiet corner', 'Take an evening walk', 'Choose a warm ritual');
  perform public._season_event_sync(connor, next_year);
  assert (select count(*) from public.season_event_awards where owner_id = connor) = 2, 'next year is a new award';
  assert (select count(*) from public.adventurer_event_owned where user_id = connor) = 1, 'cosmetic is not duplicated';

  perform set_config('request.jwt.claim.sub', connor::text, true);
  execute 'set local role authenticated';
  begin
    perform public.adventurer_set_worn('evt-frostbound-lantern', true);
    raise exception 'unready art was worn';
  exception when others then
    if sqlerrm <> 'Art not ready' then raise; end if;
  end;
  execute 'reset role';
  update public.adventurer_cosmetic_catalog set art_ready = true where id = 'evt-frostbound-lantern';
  execute 'set local role authenticated';
  perform public.adventurer_set_worn('evt-frostbound-lantern', true);
  assert exists (select 1 from public.adventurer_worn where user_id = connor and cosmetic_id = 'evt-frostbound-lantern'), 'owned ready item wears';
  begin
    perform public.adventurer_set_worn('evt-longnight-aura', true);
    raise exception 'unowned event item was worn';
  exception when others then
    if sqlerrm <> 'Locked' then raise; end if;
  end;
  execute 'reset role';

  assert (select count(*) from public.xp_ledger) = xp_rows, 'xp ledger unchanged';
  assert (select count(*) from public.companion_xp_ledger) = cxp_rows, 'companion ledger unchanged';
  assert (select count(*) from public.companion_activities) = activities + 1, 'only the logged activity was added';
  delete from public.couple_quest_awards where bond_id = bond;
  delete from public.couple_quests where bond_id = bond;
  delete from public.companion_activities where bond_id = bond;
end $$;

\ir ../../supabase/rollbacks/202612060060_season_event_cosmetics_down.sql
\ir ../../supabase/migrations/202612060060_season_event_cosmetics.sql

select 'season events smoke passed' as result;
