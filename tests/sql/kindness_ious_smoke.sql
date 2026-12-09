-- Disposable transaction only. No real account changes.
begin;
do $$
declare
  a uuid:=gen_random_uuid(); b uuid:=gen_random_uuid(); stranger uuid:=gen_random_uuid();
  bond uuid; q uuid; chore uuid; too_recent uuid; other_q uuid; other_instance uuid;
  week date:=public.quest_week_start(public.quest_game_day(now(),'America/Chicago'))-14;
  today date:=public.quest_game_day(now(),'America/Chicago');
  revision uuid; payload jsonb; receipt uuid; stamp timestamptz; xp_rows bigint; xp_total bigint; hearts bigint;
begin
  insert into auth.users(id) values(a),(b),(stranger);
  insert into public.companion_bonds(inviter_id,companion_id,status,token_hash,expires_at,accepted_at)
    values(a,b,'active',gen_random_uuid()::text,now()+interval '2 days',now()) returning id into bond;
  select count(*),coalesce(sum(amount),0) into xp_rows,xp_total from public.xp_ledger;
  select count(*) into hearts from public.relationship_heart_credits;
  insert into public.quests(owner_id,title,domain,cadence,scheduled_for,quest_type) values
    (a,'Fold laundry','home','daily',week,'scheduled') returning id into q;
  insert into public.quest_instances(owner_id,quest_id,due_date) values(a,q,week+1) returning id into chore;
  insert into public.quest_instances(owner_id,quest_id,due_date) values(a,q,today-1) returning id into too_recent;
  insert into public.quests(owner_id,title,domain,cadence,scheduled_for,quest_type) values
    (b,'Other chore','home','daily',week,'scheduled') returning id into other_q;
  insert into public.quest_instances(owner_id,quest_id,due_date) values(b,other_q,week+1) returning id into other_instance;

  perform set_config('request.jwt.claim.sub',a::text,true);
  execute 'set local role authenticated';
  perform public.kindness_propose(array['groceries','massage','dinner','movie']);
  payload:=public.kindness_state();
  revision:=(payload->'agreement'->>'revision')::uuid;
  assert not (payload->'agreement'->>'accepted')::boolean;
  begin perform public.kindness_respond(revision,true); raise exception 'self accepted';
  exception when others then if sqlerrm<>'Your partner must accept' then raise; end if; end;
  perform set_config('request.jwt.claim.sub',b::text,true);
  perform public.kindness_respond(revision,false);
  assert (public.kindness_state()->'agreement'->>'paused')::boolean;
  assert jsonb_array_length(public.kindness_state()->'ious')=0;
  perform set_config('request.jwt.claim.sub',a::text,true);
  perform public.kindness_propose(array['groceries','massage','dinner','movie']);
  revision:=(public.kindness_state()->'agreement'->>'revision')::uuid;
  perform set_config('request.jwt.claim.sub',b::text,true);
  perform public.kindness_respond(revision,true);
  begin perform public.kindness_private_state(); raise exception 'recipient got private settings';
  exception when others then if sqlerrm<>'Private owner setting' then raise; end if; end;
  begin perform public.kindness_set_rule('late_nights','groceries',true); raise exception 'recipient changed rule';
  exception when others then if sqlerrm<>'Private owner setting' then raise; end if; end;
  assert not has_table_privilege('authenticated','public.kindness_rules','SELECT');
  assert not has_table_privilege('authenticated','public.kindness_ious','SELECT');
  assert not has_function_privilege('authenticated','public._kindness_evaluate(uuid)','EXECUTE');

  perform set_config('request.jwt.claim.sub',a::text,true);
  perform public.kindness_set_rule('late_nights','groceries',true);
  perform public.kindness_set_rule('chore','massage',true);
  perform public.kindness_set_rule('clean_slip','dinner',true);
  execute 'reset role';
  assert (select count(*) from public.kindness_rules where bond_id=bond and effective_on=today+1)=3;
  -- Historical fixture deliberately makes rules active in the earlier synthetic game week.
  update public.kindness_rules set effective_on=week where bond_id=bond;
  -- Two actual late nights; the third is a manually credited night. Missing other nights do not count.
  insert into public.health_sleep_ingest(owner_id,request_id,game_day,sleep_start,sleep_end,source,credited)
  select a,gen_random_uuid(),week+n,((week+n)::timestamp+time '23:30') at time zone 'America/Chicago',
    (((week+n+1)::timestamp+time '06:00') at time zone 'America/Chicago'),'apple_health',false from generate_series(0,2) n;
  insert into public.health_lights_out(owner_id,game_day,request_id,prior_streak,xp_awarded) values(a,week+2,gen_random_uuid(),0,5);
  insert into public.life_lever_ticks(owner_id,lever_key,game_day,kind) values(a,'clean_day',week+1,'urge');
  execute 'set local role authenticated';
  payload:=public.kindness_state();
  assert jsonb_array_length(payload->'ious')=0,'unknown, urge, credited night and overdue chore do not create acts';
  assert public.kindness_private_state()::text ~ 'Fold laundry';
  begin perform public.kindness_confirm_chore(too_recent); raise exception 'recent chore accepted';
  exception when others then if sqlerrm<>'Choose an unfinished past chore after its completion window' then raise; end if; end;
  begin perform public.kindness_confirm_chore(other_instance); raise exception 'foreign chore accepted';
  exception when others then if sqlerrm<>'Choose an unfinished past chore after its completion window' then raise; end if; end;
  perform public.kindness_confirm_chore(chore);
  perform public.kindness_confirm_chore(chore);
  execute 'reset role';
  insert into public.health_sleep_ingest(owner_id,request_id,game_day,sleep_start,sleep_end,source,credited)
    values(a,gen_random_uuid(),week+3,((week+3)::timestamp+time '23:45') at time zone 'America/Chicago',
      ((week+4)::timestamp+time '06:00') at time zone 'America/Chicago','apple_health',false);
  insert into public.life_lever_ticks(owner_id,lever_key,game_day,kind) values(a,'clean_day',week+2,'slip');
  execute 'set local role authenticated';
  perform set_config('request.jwt.claim.sub',b::text,true);
  payload:=public.kindness_state();
  assert jsonb_array_length(payload->'ious')=3,'one late-week act, one verified chore and one explicit slip';
  assert payload::text !~ 'late_nights|clean_slip|occurrence|trigger|Fold laundry|sleep_start|effective_on';
  assert jsonb_array_length(public.kindness_state()->'ious')=3,'refresh does not duplicate';
  select (x->>'id')::uuid into receipt from jsonb_array_elements(payload->'ious') x where x->>'act'='massage';
  perform public.kindness_redeem(receipt);
  execute 'reset role';
  select redeemed_at into stamp from public.kindness_ious where id=receipt;
  execute 'set local role authenticated';
  perform public.kindness_redeem(receipt);
  assert (select (x->>'redeemed')::boolean from jsonb_array_elements(public.kindness_state()->'ious') x where x->>'id'=receipt::text);
  perform public.kindness_pause();
  assert (public.kindness_state()->'agreement'->>'paused')::boolean;
  assert jsonb_array_length(public.kindness_state()->'ious')=3;
  perform set_config('request.jwt.claim.sub',a::text,true);
  begin perform public.kindness_redeem(receipt); raise exception 'owner redeemed';
  exception when others then if sqlerrm<>'Only the recipient can mark a kind act done' then raise; end if; end;
  perform set_config('request.jwt.claim.sub',stranger::text,true);
  begin perform public.kindness_state(); raise exception 'stranger accessed kindness';
  exception when others then if sqlerrm<>'Companion connection required' then raise; end if; end;
  execute 'reset role';
  assert (select redeemed_at from public.kindness_ious where id=receipt)=stamp;
  assert (select count(*) from public.xp_ledger)=xp_rows;
  assert (select coalesce(sum(amount),0) from public.xp_ledger)=xp_total;
  assert (select count(*) from public.relationship_heart_credits)=hearts;
end $$;
rollback;
select 'kindness ious smoke passed' as result;
