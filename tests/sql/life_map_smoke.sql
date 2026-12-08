-- Owner-only Life Map. Disposable database only.
\set ON_ERROR_STOP on

do $$
declare
  owner uuid := '00000000-0000-0000-0000-00000000f871';
  partner uuid := '00000000-0000-0000-0000-00000000f872';
  fight uuid;
  quest uuid;
  board jsonb;
  before_c integer;
  before_i integer;
begin
  insert into auth.users(id) values (owner), (partner);
  insert into public.companion_bonds(inviter_id, companion_id, status, token_hash, expires_at, accepted_at)
  values (owner, partner, 'active', 'lifemap-f871', now() + interval '2 days', now());
  execute 'reset role';
  select count(*) into before_c from public.xp_ledger;
  select count(*) into before_i from public.companion_xp_ledger;
  perform set_config('request.jwt.claim.sub', owner::text, true);
  execute 'set local role authenticated';
  board := public.life_map_board();
  assert board->>'vision' is null;
  assert board->>'antiVision' is null;
  perform public.life_map_save('The drift', null, null, null, array['No new subscriptions']);
  fight := public.life_boss_start('December build', 'Ship the map', date '2026-12-01', date '2026-12-31', 4);
  begin
    perform public.life_boss_start('Second fight', null, null, null, null);
    raise exception 'two active fights';
  exception when others then
    if sqlerrm <> 'One boss fight at a time' then raise; end if;
  end;
  execute 'reset role';
  insert into public.quests(owner_id, title, domain, cadence, quest_type)
  values (owner, 'Tagged step', 'personal_growth', 'daily', 'scheduled')
  returning id into quest;
  execute 'set local role authenticated';
  perform public.life_map_tag(quest, fight);
  execute 'reset role';
  insert into public.quest_instances(owner_id, quest_id, due_date, status, completed_at)
  values
    (owner, quest, date '2026-12-07', 'completed', (timestamp '2026-12-07 12:00') at time zone 'America/Chicago'),
    (owner, quest, date '2026-11-01', 'completed', (timestamp '2026-11-01 12:00') at time zone 'America/Chicago');
  execute 'set local role authenticated';
  board := public.life_map_board();
  assert (board->'fights'->0->>'done')::int = 1, board::text;
  assert (board->'fights'->0->>'target')::int = 4;
  assert board->>'antiVision' = 'The drift';
  execute 'reset role';
  assert (select count(*) from public.xp_ledger) = before_c, 'map edits pay nothing';
  assert (select count(*) from public.companion_xp_ledger) = before_i;

  perform set_config('request.jwt.claim.sub', partner::text, true);
  execute 'set local role authenticated';
  assert (select count(*) from public.life_maps) = 0, 'partner cannot read the map';
  assert (select count(*) from public.life_boss_fights) = 0, 'partner cannot read fights';
  board := public.life_map_board();
  assert board::text !~ 'The drift';
  assert board::text !~ 'December build';
  begin
    perform public.life_map_tag(quest, fight);
    raise exception 'partner tagged';
  exception when others then
    if sqlerrm <> 'Not your boss fight' then raise; end if;
  end;
  perform set_config('request.jwt.claim.sub', owner::text, true);
  perform public.life_boss_finish(fight, 'won');
  begin
    perform public.life_map_tag(quest, fight);
    raise exception 'won fight stayed taggable';
  exception when others then
    if sqlerrm <> 'Not your boss fight' then raise; end if;
  end;
  board := public.life_map_board();
  assert board->'fights'->0->>'status' = 'won';
  perform set_config('request.jwt.claim.sub', '', true);
  begin
    perform public.life_map_board();
    raise exception 'signed out read';
  exception when others then
    if sqlerrm <> 'Sign-in required' then raise; end if;
  end;
  execute 'reset role';
  assert (select count(*) from public.xp_ledger) = before_c;
  assert (select boss_fight_id from public.quests where id = quest) = fight;
end $$;

\ir ../../supabase/rollbacks/202612070010_life_map.sql
\ir ../../supabase/migrations/202612070010_life_map.sql
\ir ../../supabase/rollbacks/202612070010_life_map.sql

select 'life map smoke passed' as result;
