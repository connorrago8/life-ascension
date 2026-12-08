-- Disposable local PostgreSQL: prove the real server completion paths on both roles.
begin;
insert into auth.users(id) values ('00000000-0000-0000-0000-00000000a711'), ('00000000-0000-0000-0000-00000000a712');
do $$
declare
  a uuid := '00000000-0000-0000-0000-00000000a711';
  b uuid := '00000000-0000-0000-0000-00000000a712';
  who uuid; today date; code text; s jsonb; receipt jsonb; instance uuid; qid uuid;
begin
  perform set_config('request.jwt.claim.sub', a::text, true);
  code := public.companion_invite()->>'code';
  perform set_config('request.jwt.claim.sub', b::text, true);
  perform public.companion_accept(code);
  foreach who in array array[a,b] loop
    perform set_config('request.jwt.claim.sub', (case when who=a then b else a end)::text, true);
    today := public.quest_game_day(now(), public.quest_timezone(who));
    s := public.companion_send_quest('Grace boundary fixture', null, today-7, null, 'daily');
    instance := (s->>'instanceId')::uuid;
    perform set_config('request.jwt.claim.sub', who::text, true);
    receipt := public.companion_complete_quest((s->>'questId')::uuid);
    assert receipt->>'status' = 'completed', receipt::text;
    assert (public.set_quest_instance_status_v2(instance,'complete')->>'xp_awarded')::int=0;
    assert public.set_quest_instance_status(instance,'complete')='completed';
    assert (select count(*) from public.xp_ledger where instance_id=instance)=1;
    perform set_config('request.jwt.claim.sub', (case when who=a then b else a end)::text, true);
    s := public.companion_send_quest('Expired fixture',null,today-8,null,'daily');
    perform set_config('request.jwt.claim.sub', who::text, true);
    begin
      perform public.companion_complete_quest((s->>'questId')::uuid);
      raise exception 'expired fixture unexpectedly completed';
    exception when raise_exception then
      assert sqlerrm='Partner quest grace period has ended', sqlerrm;
    end;
    insert into public.quests(owner_id,title,domain,cadence,scheduled_for,quest_type)
      values(who,'Ordinary fixture','relationships','daily',today-3,'scheduled') returning id into qid;
    insert into public.quest_instances(owner_id,quest_id,due_date) values(who,qid,today-3) returning id into instance;
    begin
      perform public.set_quest_instance_status(instance,'complete');
      raise exception 'ordinary late fixture unexpectedly completed';
    exception when raise_exception then
      assert sqlerrm='Daily quests can only be completed for today or the previous 2 days', sqlerrm;
    end;
  end loop;
end $$;
rollback;
select 'partner quest grace smoke passed' as result;
