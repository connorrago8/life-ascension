-- Life Map snapshots, milestone progression, reusable lever templates, and owner-only due quests.
\set ON_ERROR_STOP on

do $$
declare
  owner uuid := '00000000-0000-0000-0000-00000000f921';
  partner uuid := '00000000-0000-0000-0000-00000000f922';
  fight uuid;
  stone uuid;
  quest uuid;
  lever_quest uuid;
  card uuid;
  board jsonb;
  lever_board jsonb;
  due jsonb;
  before_c integer;
  v_today date;
begin
  insert into auth.users(id) values (owner), (partner);
  insert into public.companion_bonds(inviter_id, companion_id, status, token_hash, expires_at, accepted_at)
  values (owner, partner, 'active', 'map-v14-f921', now() + interval '2 days', now());
  execute 'reset role';
  select count(*) into before_c from public.xp_ledger;
  perform set_config('request.jwt.claim.sub', owner::text, true);
  execute 'set local role authenticated';

  assert (select count(*) from public.life_quest_templates) = 5, 'five reusable lever templates exist';
  lever_board := public.life_lever_board();
  assert jsonb_array_length(lever_board) = 5, 'all five templates appear on the owner''s map';

  perform public.life_map_save('First direction', 'A quiet win', 'Steady', 'One year', array['No new debt']);
  perform public.life_map_save('Second direction', 'A quiet win', 'Steady', 'One year', array['No new debt']);
  assert (select count(*) from public.life_map_snapshots where owner_id = owner) = 2, 'edits keep history';
  assert (select anti_vision from public.life_map_snapshots order by saved_at limit 1) = 'First direction';
  assert (select anti_vision from public.life_maps where owner_id = owner) = 'Second direction';

  fight := public.life_boss_start('Practice month', null, current_date, current_date + 30, null);
  stone := public.life_milestone_add(fight, 'Show up', 'Owner checks this', null, 1);
  execute 'reset role';
  insert into public.quests(owner_id, title, domain, cadence, quest_type)
  values (owner, 'Evidence only', 'personal_growth', 'daily', 'scheduled') returning id into quest;
  insert into public.quest_instances(owner_id, quest_id, due_date, status, completed_at)
  values (owner, quest, current_date, 'completed', pg_catalog.now());
  execute 'set local role authenticated';
  perform public.life_milestone_tag(quest, stone);
  assert (select completed_at from public.life_boss_milestones where id = stone) is null, 'a quest completed a milestone';
  perform public.life_milestone_check(stone, true);
  assert (select completed_at from public.life_boss_milestones where id = stone) is not null;
  perform public.life_boss_reflect(fight, 'won', 'The week got quieter');
  assert (select reflection from public.life_boss_fights where id = fight) = 'The week got quieter';

  perform public.life_lever_enable('clean_day', 'Clean day');
  select quest_id into lever_quest from public.life_daily_levers where owner_id = owner and lever_key = 'clean_day';
  assert lever_quest is not null, 'Clean day links to a real reusable quest template';
  assert (select template_id is not null from public.life_daily_levers where owner_id = owner and lever_key = 'clean_day');
  assert (select cadence = 'daily' and quest_type = 'scheduled' from public.quests where id = lever_quest);
  execute 'reset role';
  insert into public.quest_instances(owner_id, quest_id, due_date, status, completed_at)
  values (owner, lever_quest, current_date, 'completed', pg_catalog.now());
  execute 'set local role authenticated';
  assert (select kind = 'done' from public.life_lever_ticks where owner_id = owner and lever_key = 'clean_day');
  perform public.life_lever_tick('clean_day', 'urge');
  execute 'reset role';
  assert public.life_clean_streak(owner) = 1, 'urge counts';
  execute 'set local role authenticated';
  perform public.life_lever_tick('clean_day', 'slip');
  execute 'reset role';
  assert public.life_clean_streak(owner) = 0, 'slip restarts';

  execute 'set local role authenticated';
  perform public.life_lever_enable('lights_out', 'Lights Out');
  perform public.life_lever_enable('money_move', 'Money move');
  assert (select quest_id is null from public.life_daily_levers where owner_id = owner and lever_key = 'lights_out'), 'Lights Out does not create a duplicate quest';
  assert (select quest_id is null from public.life_daily_levers where owner_id = owner and lever_key = 'money_move'), 'Money move remains finance-verified, not a manually completed quest';
  assert (select template_id is not null from public.life_daily_levers where owner_id = owner and lever_key = 'lights_out');
  assert (select template_id is not null from public.life_daily_levers where owner_id = owner and lever_key = 'money_move');

  execute 'reset role';
  assert (select count(*) from public.xp_ledger) = before_c, 'map and template setup paid XP';
  v_today := public.quest_game_day(pg_catalog.now(), 'America/Chicago');
  execute 'reset role';
  insert into public.finance_card_accounts(owner_id, issuer, due_day, verified)
  values (owner, 'Sample Issuer', extract(day from v_today + 2)::int, true)
  returning id into card;
  insert into public.finance_card_autopay(card_id, day) values (card, null);
  execute 'set local role authenticated';
  due := public.finance_due_board();
  assert due->>'f0' = 'false', due::text;
  assert due->'quests'->0->>'state' = 'visible', due::text;
  assert due::text !~ 'amount';
  assert due->'quests'->0->'autopayDays'->>0 is null or due->'quests'->0->'autopayDays'->0 = 'null'::jsonb;

  perform set_config('request.jwt.claim.sub', partner::text, true);
  assert (select count(*) from public.life_maps) = 0, 'partner read the map';
  assert (select count(*) from public.life_map_snapshots) = 0;
  assert (select count(*) from public.life_boss_milestones) = 0;
  assert (select count(*) from public.life_daily_levers) = 0, 'partner read owner''s lever links';
  lever_board := public.life_lever_board();
  assert jsonb_array_length(lever_board) = 5, 'generic template catalog is available';
  assert not exists (select 1 from jsonb_array_elements(lever_board) as x where x->>'questId' is not null), 'partner payload contains no owner quest links';
  assert not exists (select 1 from jsonb_array_elements(lever_board) as x where x ?| array['amount','balance','transaction','ownerId']), 'partner payload contains no finance data';
  begin
    perform public.finance_due_board();
    raise exception 'partner read finance';
  exception when others then
    if sqlerrm <> 'Finance is owner-only' then raise; end if;
  end;
  execute 'reset role';
end $$;

\ir ../../supabase/rollbacks/202612070080_daily_quest_templates_down.sql
\ir ../../supabase/rollbacks/202612070060_life_map_v14_down.sql
\ir ../../supabase/migrations/202612070060_life_map_v14.sql
\ir ../../supabase/migrations/202612070080_daily_quest_templates.sql
\ir ../../supabase/rollbacks/202612070080_daily_quest_templates_down.sql
\ir ../../supabase/rollbacks/202612070060_life_map_v14_down.sql

select 'life map v14 smoke passed' as result;
