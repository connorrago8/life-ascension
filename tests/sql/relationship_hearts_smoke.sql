-- Relationship hearts. Disposable database only. Existing awards are not copied in.
\set ON_ERROR_STOP on

do $$
declare
  connor uuid := '00000000-0000-0000-0000-00000000f851';
  izzy uuid := '00000000-0000-0000-0000-00000000f852';
  stranger uuid := '00000000-0000-0000-0000-00000000f853';
  bond uuid;
  quest uuid;
  goal uuid;
  step uuid;
  night uuid;
  r jsonb;
  summary jsonb;
  before_c integer;
  before_i integer;
  credits integer;
begin
  insert into auth.users(id) values (connor), (izzy), (stranger);
  insert into public.companion_bonds(inviter_id, companion_id, status, token_hash, expires_at, accepted_at)
  values (connor, izzy, 'active', 'hearts-f851', now() + interval '2 days', now())
  returning id into bond;
  perform set_config('request.jwt.claim.sub', connor::text, true);
  execute 'set local role authenticated';
  quest := public.couple_quest_create('A shared walk', 'Together.', 'once');
  perform public.couple_quest_mark(quest);
  assert (select count(*) from public.relationship_heart_credits where bond_id = bond) = 0, 'one mark earns nothing';
  assert (select count(*) from public.couple_quest_awards where quest_id = quest) = 0;

  goal := public.couple_goal_start(null, 'Heart goal', array['First', 'Second', 'Third'], null, null);
  select id into step from public.couple_quests where goal_id = goal and goal_position = 1;
  perform public.couple_quest_mark(step);
  perform set_config('request.jwt.claim.sub', izzy::text, true);
  execute 'reset role';
  select count(*) into before_c from public.xp_ledger;
  select count(*) into before_i from public.companion_xp_ledger;
  execute 'set local role authenticated';
  r := public.couple_quest_mark(step);
  assert (r->>'izzyXp')::int = 10, r::text;
  execute 'reset role';
  assert (select count(*) from public.relationship_heart_credits where bond_id = bond) = 1, 'a goal step credits';
  assert (select count(*) from public.xp_ledger) = before_c + 1;
  assert (select count(*) from public.companion_xp_ledger) = before_i + 1;

  execute 'set local role authenticated';
  perform set_config('request.jwt.claim.sub', connor::text, true);
  perform public.couple_quest_mark(quest);
  perform set_config('request.jwt.claim.sub', izzy::text, true);
  r := public.couple_quest_mark(quest);
  assert (r->>'awarded')::boolean, r::text;
  execute 'reset role';
  assert (select count(*) from public.relationship_heart_credits where bond_id = bond) = 1, 'same day pays and does not credit again';
  assert (select count(*) from public.xp_ledger) = before_c + 2;

  execute 'set local role authenticated';
  perform set_config('request.jwt.claim.sub', connor::text, true);
  night := public.couple_create_date_night('Unagreed picnic', array['Pack', 'Eat'], 4, 18, 0);
  begin
    perform public.couple_quest_mark(night);
    raise exception 'proposed date credited';
  exception when others then
    if sqlerrm <> 'This date is not agreed yet.' then raise; end if;
  end;
  perform set_config('request.jwt.claim.sub', izzy::text, true);
  perform public.couple_date_respond(night, false);
  execute 'reset role';
  assert (select count(*) from public.relationship_heart_credits where bond_id = bond) = 1, 'a decline earns nothing';

  r := public.couple_quest_mark(step);
  execute 'set local role authenticated';
  r := public.couple_quest_mark(step);
  assert (r->>'already')::boolean, r::text;
  execute 'reset role';
  assert (select count(*) from public.relationship_heart_credits where bond_id = bond) = 1, 're-award stays one credit';

  select count(*) into before_c from public.xp_ledger;
  select count(*) into before_i from public.companion_xp_ledger;
  insert into public.couple_quest_awards(quest_id, period_key, bond_id, personal_quest_id, instance_id, companion_xp, created_at)
  select quest, date '2020-01-01' + g, bond, gen_random_uuid(), gen_random_uuid(), 0,
    ((date '2020-01-01' + g)::timestamp + time '12:00') at time zone 'America/Chicago'
  from generate_series(1, 30) g;
  assert (select count(*) from public.xp_ledger) = before_c, 'credits write no ledger rows';
  assert (select count(*) from public.companion_xp_ledger) = before_i, 'credits write no companion ledger rows';
  select count(*) into credits from public.relationship_heart_credits where bond_id = bond;
  assert credits = 31, credits::text;
  summary := public.relationship_hearts_summary(bond);
  assert (summary->>'hearts')::int = 10, summary::text;
  assert summary->>'rank' = 'Hearthbound';
  assert (summary->>'full')::boolean;
  assert summary::text !~ 'connorXp';

  delete from public.couple_quests where id = step;
  assert (select count(*) from public.relationship_heart_credits where bond_id = bond) = 31, 'removing a quest keeps the credit';

  perform set_config('request.jwt.claim.sub', stranger::text, true);
  execute 'set local role authenticated';
  assert (select count(*) from public.relationship_heart_credits) = 0, 'stranger cannot read';
  begin
    perform public.relationship_hearts();
    raise exception 'stranger read hearts';
  exception when others then
    if sqlerrm <> 'Companion connection required' then raise; end if;
  end;
  perform set_config('request.jwt.claim.sub', '', true);
  begin
    perform public.relationship_hearts();
    raise exception 'signed out read hearts';
  exception when others then
    if sqlerrm <> 'Sign-in required' then raise; end if;
  end;
  execute 'reset role';
end $$;

\ir ../../supabase/rollbacks/202612060090_relationship_hearts_down.sql
\ir ../../supabase/migrations/202612060090_relationship_hearts.sql
\ir ../../supabase/rollbacks/202612060090_relationship_hearts_down.sql

select 'relationship hearts smoke passed' as result;
