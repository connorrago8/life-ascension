-- Goals and date proposals. Disposable database only.
\set ON_ERROR_STOP on

do $$
declare
  connor uuid := '00000000-0000-0000-0000-00000000f841';
  izzy uuid := '00000000-0000-0000-0000-00000000f842';
  goal uuid;
  step1 uuid;
  step2 uuid;
  night uuid;
  v_status text;
  v_day date;
  board jsonb;
  before_c2 integer;
  before_i2 integer;
  bond uuid;
  r jsonb;
  before_i integer;
  before_c integer;
begin
  insert into auth.users(id) values (connor), (izzy);
  insert into public.companion_bonds(inviter_id, companion_id, status, token_hash, expires_at, accepted_at)
  values (connor, izzy, 'active', 'goals-f841', now() + interval '2 days', now());
  perform set_config('request.jwt.claim.sub', connor::text, true);
  execute 'set local role authenticated';
  goal := public.couple_goal_start('next-getaway', 'The Next Getaway', array['Choose destination', 'Agree on budget', 'Set a target date'], null, null);
  select id into step1 from public.couple_quests where goal_id = goal and goal_position = 1;
  select id into step2 from public.couple_quests where goal_id = goal and goal_position = 2;
  begin
    perform public.couple_quest_mark(step2);
    raise exception 'step 2 was open';
  exception when others then
    if sqlerrm <> 'Finish the earlier step first' then raise; end if;
  end;
  select count(*) into before_c from public.xp_ledger where owner_id = connor;
  select count(*) into before_i from public.companion_xp_ledger where owner_id = izzy;
  perform public.couple_quest_mark(step1);
  perform set_config('request.jwt.claim.sub', izzy::text, true);
  r := public.couple_quest_mark(step1);
  assert (r->>'izzyXp')::int = 10, r::text;
  assert (select count(*) from public.companion_xp_ledger where owner_id = izzy) = before_i + 1,
    'izzy ledger ' || before_i || ' to ' || (select count(*) from public.companion_xp_ledger where owner_id = izzy);
  execute 'reset role';
  assert (select count(*) from public.xp_ledger where owner_id = connor) > before_c,
    'connor ledger ' || before_c || ' to ' || (select count(*) from public.xp_ledger where owner_id = connor);
  execute 'set local role authenticated';
  begin
    perform public.couple_quest_mark(step2);
    raise exception 'same day step opened';
  exception when others then
    if sqlerrm <> 'Next step opens tomorrow at 5 AM' then raise; end if;
  end;
  execute 'reset role';
  v_day := public.quest_game_day(pg_catalog.now(), 'America/Chicago');
  update public.couple_quest_awards set created_at = ((v_day + 1)::timestamp + time '04:59') at time zone 'America/Chicago' where quest_id = step1;
  execute 'set local role authenticated';
  begin
    perform public.couple_quest_mark(step2);
    raise exception '04:59 opened the next step';
  exception when others then
    if sqlerrm <> 'Next step opens tomorrow at 5 AM' then raise; end if;
  end;
  execute 'reset role';
  update public.couple_quest_awards set created_at = ((v_day + 1)::timestamp + time '05:00') at time zone 'America/Chicago' where quest_id = step1;
  execute 'set local role authenticated';
  perform set_config('request.jwt.claim.sub', connor::text, true);
  perform public.couple_quest_mark(step2);
  perform set_config('request.jwt.claim.sub', izzy::text, true);
  perform public.couple_quest_mark(step2);
  select id into step1 from public.couple_quests where goal_id = goal and goal_position = 3;
  execute 'reset role';
  update public.couple_quest_awards set created_at = created_at - interval '2 days' where quest_id = step2;
  execute 'set local role authenticated';
  perform set_config('request.jwt.claim.sub', connor::text, true);
  perform public.couple_quest_mark(step1);
  perform set_config('request.jwt.claim.sub', izzy::text, true);
  perform public.couple_quest_mark(step1);
  assert (select status from public.couple_goals where id = goal) = 'completed', 'goal seals itself';
  execute 'reset role';
  assert (select count(*) from public.xp_ledger where owner_id = connor) = before_c + 3, 'three steps, no extra';
  assert (select count(*) from public.companion_xp_ledger where owner_id = izzy) = before_i + 3, 'izzy paid once per step';
  execute 'set local role authenticated';
  r := public.couple_quest_mark(step1);
  assert (r->>'already')::boolean, r::text;
  execute 'reset role';
  assert (select count(*) from public.companion_xp_ledger where owner_id = izzy) = before_i + 3, 're-mark writes nothing';
  execute 'set local role authenticated';

  perform set_config('request.jwt.claim.sub', connor::text, true);
  perform public.couple_goal_start(null, 'Second goal', array['One', 'Two', 'Three'], null, null);
  perform public.couple_goal_start(null, 'Third goal', array['One', 'Two', 'Three'], null, null);
  begin
    perform public.couple_goal_start(null, 'The Next Getaway', array['Choose destination', 'Agree on budget', 'Set a target date'], null, null);
    raise exception 'duplicate title started';
  exception when others then
    if sqlerrm <> 'Duplicate title' then raise; end if;
  end;
  perform public.couple_goal_start(null, 'Fourth goal', array['One', 'Two', 'Three'], null, null);
  begin
    perform public.couple_goal_start(null, 'Fifth goal', array['One', 'Two', 'Three'], null, null);
    raise exception 'fourth active goal started';
  exception when others then
    if sqlerrm <> 'Too many goals' then raise; end if;
  end;
  execute 'reset role';
  select count(*) into before_c2 from public.xp_ledger where owner_id = connor;
  select count(*) into before_i2 from public.companion_xp_ledger where owner_id = izzy;
  execute 'set local role authenticated';
  perform public.couple_goal_archive((select id from public.couple_goals where title = 'Second goal'));
  execute 'reset role';
  assert (select status from public.couple_goals where title = 'Second goal') = 'archived';
  assert (select count(*) from public.xp_ledger where owner_id = connor) = before_c2, 'archive keeps paid history';
  assert (select count(*) from public.companion_xp_ledger where owner_id = izzy) = before_i2;
  execute 'set local role authenticated';
  board := public.couple_goals_board();
  assert board::text !~ 'connorXp' and board::text !~ 'izzyXp', board::text;

  night := public.couple_create_date_night('Window picnic', array['Pack', 'Eat'], 6, 18, 0);
  select plan_status into v_status from public.couple_quests where id = night;
  assert v_status = 'proposed', coalesce(v_status, 'null');
  begin
    perform public.couple_date_respond(night, true);
    raise exception 'proposer accepted';
  exception when others then
    if sqlerrm <> 'Date not agreed yet' then raise; end if;
  end;
  perform set_config('request.jwt.claim.sub', izzy::text, true);
  perform public.couple_date_respond(night, true);
  assert (select plan_status from public.couple_quests where id = night) = 'agreed';
  execute 'reset role';
  select count(*) into before_c2 from public.xp_ledger;
  select count(*) into before_i2 from public.companion_xp_ledger;
  update public.couple_quests set due_at = pg_catalog.now() where id = night;
  execute 'set local role authenticated';
  perform set_config('request.jwt.claim.sub', connor::text, true);
  perform public.couple_quest_mark(night);
  perform set_config('request.jwt.claim.sub', izzy::text, true);
  r := public.couple_quest_mark(night);
  assert (r->>'izzyXp')::int = 10, r::text;
  execute 'reset role';
  assert (select count(*) from public.xp_ledger) = before_c2 + 1, 'date pays connor once';
  assert (select count(*) from public.companion_xp_ledger) = before_i2 + 1;

  execute 'set local role authenticated';
  perform set_config('request.jwt.claim.sub', connor::text, true);
  night := public.couple_create_date_night('Puzzle night', array['Set up', 'Play'], 3, 19, 0);
  begin
    perform public.couple_quest_mark(night);
    raise exception 'proposed date was marked';
  exception when others then
    if sqlerrm <> 'This date is not agreed yet.' then raise; end if;
  end;
  perform set_config('request.jwt.claim.sub', izzy::text, true);
  perform public.couple_date_respond(night, false);
  board := public.couple_board();
  assert board->'quests' @> jsonb_build_array(jsonb_build_object('id', night)) is not true;
  assert board->'dates' @> jsonb_build_array(jsonb_build_object('id', night));
  execute 'reset role';
  assert (select count(*) from public.couple_quest_awards where quest_id = night) = 0, 'decline pays nothing';

  execute 'set local role authenticated';
  perform set_config('request.jwt.claim.sub', izzy::text, true);
  perform public.couple_date_reschedule(night, 5, 18, 0);
  assert (select plan_status from public.couple_quests where id = night) = 'proposed';
  assert (select proposed_by from public.couple_quests where id = night) = izzy;
  assert (select due_at > pg_catalog.now() from public.couple_quests where id = night);

  execute 'reset role';
  select bond_id into bond from public.couple_quests where id = night;
  alter table public.couple_quests disable trigger couple_date_night_guard;
  insert into public.couple_quests(bond_id, title, cadence, kind, title_key, plan_status, created_by)
  values (bond, 'Already agreed picnic', 'once', 'date_night', 'already agreed picnic', 'agreed', connor);
  alter table public.couple_quests enable trigger couple_date_night_guard;
  assert (select plan_status from public.couple_quests where title = 'Already agreed picnic') = 'agreed';

  insert into auth.users(id) values ('00000000-0000-0000-0000-00000000f843');
  perform set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000f843', true);
  execute 'set local role authenticated';
  assert (select count(*) from public.couple_goals) = 0, 'stranger cannot read goals';
  begin
    perform public.couple_goal_start(null, 'Sneaky', array['One', 'Two', 'Three'], null, null);
    raise exception 'stranger wrote a goal';
  exception when others then
    if sqlerrm <> 'Companion connection required' then raise; end if;
  end;
  perform set_config('request.jwt.claim.sub', '', true);
  assert (select count(*) from public.couple_goals) = 0, 'signed out cannot read goals';
  begin
    perform public.couple_goals_board();
    raise exception 'signed out read the board';
  exception when others then
    if sqlerrm <> 'Sign-in required' then raise; end if;
  end;
  execute 'reset role';
end $$;

\ir ../../supabase/rollbacks/202612060030_couple_goals_date_plans_down.sql
\ir ../../supabase/migrations/202612060030_couple_goals_date_plans.sql

select 'couple goals smoke passed' as result;
