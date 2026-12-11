begin;
insert into auth.users(id) values ('00000000-0000-0000-0000-00000000a721'), ('00000000-0000-0000-0000-00000000a722');
do $$
declare
 a uuid:='00000000-0000-0000-0000-00000000a721';
 b uuid:='00000000-0000-0000-0000-00000000a722';
 today date; week date; qid uuid; hidden uuid; private_q uuid; fixed uuid; r jsonb; original uuid; k integer;
begin
 perform set_config('request.jwt.claim.sub',a::text,true);
 today:=public.quest_today(); week:=public.quest_week_start(today);
 insert into public.quests(owner_id,title,domain,cadence,scheduled_for,quest_type) values(a,'Fold laundry','relationships','daily',today,'scheduled') returning id into qid;
 -- Find an unrevealed flexible weekly occurrence if still before the latest weekly reveal.
 for k in 1..128 loop
   hidden:=gen_random_uuid();
   exit when now()<public.quest_weekly_appears_at(a,hidden,week,public.quest_timezone(a));
 end loop;
 insert into public.quests(id,owner_id,title,domain,cadence,scheduled_for,quest_type) values(hidden,a,'Clean kitchen','relationships','weekly',week,'scheduled');
 if now()<public.quest_weekly_appears_at(a,hidden,week,public.quest_timezone(a)) then
   original:=public.ensure_quest_instance(hidden,today);
   begin
     perform public.set_quest_instance_status_v2(original,'complete');
     raise exception 'ordinary completion bypassed reveal';
   exception when raise_exception then assert sqlerrm='This weekly quest is not on your board yet',sqlerrm;
   end;
 else
   raise notice 'Weekly reveal has already passed this week; testing ordinary journal completion';
 end if;
 insert into public.quests(owner_id,title,domain,cadence,scheduled_for,quest_type) values(b,'Other account','relationships','daily',today,'scheduled') returning id into private_q;
 assert exists(select 1 from public.journal_quest_options() where quest_id=qid);
 assert exists(select 1 from public.journal_quest_options() where quest_id=hidden);
 assert not exists(select 1 from public.journal_quest_options() where quest_id=private_q);
 if extract(isodow from today)<7 then
   insert into public.quests(owner_id,title,domain,cadence,scheduled_for,quest_type,fixed_reveal,weekly_weekday)
     values(a,'Fixed weekday fixture','career','weekly',week,'scheduled',true,7) returning id into fixed;
   assert not exists(select 1 from public.journal_quest_options() where quest_id=fixed);
 end if;
 assert not exists(select 1 from public.quest_instances where quest_id=qid), 'read created instances';
 begin
  perform public.complete_journal_quest(private_q,today);
  raise exception 'cross-account completion accepted';
 exception when raise_exception then assert sqlerrm='Quest not found',sqlerrm;
 end;
 r:=public.complete_journal_quest(qid,today);
 assert (r->>'quest_completion_confirmed')::boolean;
 assert (r->>'xp_awarded')::integer=10;
 assert not exists(select 1 from public.journal_quest_options() where quest_id=qid);
 r:=public.complete_journal_quest(hidden,week);
 assert (r->>'quest_completion_confirmed')::boolean;
 r:=public.complete_journal_quest(hidden,week);
 assert (r->>'xp_awarded')::integer=0;
 assert (select count(*) from public.xp_ledger where owner_id=a)=2;
 assert not exists(select 1 from public.journal_quest_options() where quest_id=hidden);
 assert not has_function_privilege('authenticated','public._set_quest_instance_status_v2(uuid,text,boolean)','EXECUTE');
end $$;
rollback;
select 'home journal smoke passed' as result;
