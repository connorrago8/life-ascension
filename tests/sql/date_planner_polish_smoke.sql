-- Disposable/test transaction only. Fixtures are isolated by a savepoint.
savepoint date_planner_fixture;
do $$
declare
  a uuid := '00000000-0000-0000-0000-00000000fa71';
  b uuid := '00000000-0000-0000-0000-00000000fa72';
  c uuid := '00000000-0000-0000-0000-00000000fa73';
  d uuid := '00000000-0000-0000-0000-00000000fa74';
  q uuid; q2 uuid; other_q uuid;
  day date := (now() at time zone 'America/Chicago')::date + 14;
  due timestamptz; due2 timestamptz;
  xp_count bigint; ixp_count bigint; heart_count bigint;
begin
  insert into auth.users(id) values (a),(b),(c),(d);
  insert into public.companion_bonds(inviter_id,companion_id,status,token_hash,expires_at,accepted_at)
  values(a,b,'active','date-fixture-1',now()+interval '2 days',now()),(c,d,'active','date-fixture-2',now()+interval '2 days',now());
  select count(*) into xp_count from public.xp_ledger;
  select count(*) into ixp_count from public.companion_xp_ledger;
  select count(*) into heart_count from public.relationship_heart_credits;
  assert (select count(*) from public.date_night_ideas)=50;
  assert not has_table_privilege('authenticated','public.couple_date_events','SELECT');
  perform set_config('request.jwt.claim.sub',a::text,true);
  execute 'set local role authenticated';
  q := public.couple_create_date_night_at('Fixture coffee',array['Coffee'],day,19,0);
  assert q = public.couple_create_date_night_at('Fixture coffee',array['Coffee'],day,19,0);
  due := (day::timestamp+time '19:00') at time zone 'America/Chicago';
  assert (select due_at from public.couple_quests where id=q)=due;
  begin
    perform public.couple_date_respond_at(q,true,due);
    raise exception 'proposer accepted own proposal';
  exception when others then if sqlerrm <> 'Date not agreed yet' then raise; end if; end;
  perform set_config('request.jwt.claim.sub',b::text,true);
  perform public.couple_date_respond_at(q,true,due);
  perform public.couple_date_respond_at(q,true,due);
  assert (public.couple_date_last_accepted()->>q::text)::timestamptz=due;
  assert exists(select 1 from jsonb_array_elements(public.couple_board()->'quests') j where j->>'id'=q::text and (j->>'dueAt')::timestamptz=due);
  perform public.couple_date_reschedule_at(q,day+2,18,30,due);
  perform public.couple_date_reschedule_at(q,day+2,18,30,due);
  due2 := ((day+2)::timestamp+time '18:30') at time zone 'America/Chicago';
  assert (public.couple_date_last_accepted()->>q::text)::timestamptz=due;
  perform set_config('request.jwt.claim.sub',a::text,true);
  assert (public.couple_date_last_accepted()->>q::text)::timestamptz=due;
  assert exists(select 1 from jsonb_array_elements(public.couple_board()->'dates') j where j->>'id'=q::text and (j->>'dueAt')::timestamptz=due2 and j->>'planStatus'='proposed');
  begin
    perform public.couple_date_respond_at(q,true,due);
    raise exception 'stale proposal accepted';
  exception when others then if sqlerrm <> 'Date changed. Review the latest suggestion.' then raise; end if; end;
  perform public.couple_date_respond_at(q,false,due2);
  perform public.couple_date_respond_at(q,false,due2);
  q2 := public.couple_create_date_night_at('Fixture museum',array['Museum'],day,20,0);
  perform set_config('request.jwt.claim.sub',c::text,true);
  assert public.couple_date_last_accepted()='{}'::jsonb;
  other_q := public.couple_create_date_night_at('Other fixture',array['Walk'],day,16,0);
  begin
    perform public.couple_date_respond(q2,true);
    raise exception 'other bond updated';
  exception when others then if sqlerrm <> 'Date not found' then raise; end if; end;
  begin
    perform public.couple_date_reschedule_at(q,day,18,0,due2);
    raise exception 'other bond rescheduled';
  exception when others then if sqlerrm <> 'Date not found' then raise; end if; end;
  execute 'reset role';
  assert (select count(*) from public.couple_date_events where quest_id=q)=4;
  assert (select plan_status from public.couple_quests where id=q)='declined';
  assert (select count(*) from public.xp_ledger)=xp_count;
  assert (select count(*) from public.companion_xp_ledger)=ixp_count;
  assert (select count(*) from public.relationship_heart_credits)=heart_count;
end $$;
rollback to savepoint date_planner_fixture;
select 'date planner polish smoke passed' as result;
