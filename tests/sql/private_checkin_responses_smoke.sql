-- Run only inside a disposable database or rolled-back transaction.
begin;
do $$
declare
  a uuid := gen_random_uuid();
  b uuid := gen_random_uuid();
  outsider uuid := gen_random_uuid();
  e uuid;
  legacy uuid;
  solo uuid;
  payload jsonb;
  xp_before bigint;
  hearts_before bigint;
begin
  insert into auth.users(id) values(a),(b),(outsider);
  insert into public.companion_bonds(inviter_id,companion_id,status,token_hash,expires_at,accepted_at)
  values(a,b,'active',gen_random_uuid()::text,now()+interval '1 day',now());
  select count(*) into xp_before from public.xp_ledger;
  select count(*) into hearts_before from public.relationship_heart_credits;
  perform set_config('request.jwt.claim.sub',a::text,true);
  execute 'set local role authenticated';
  legacy:=public.couple_checkin_save('Legacy feeling','Legacy help',true);
  e:=public.my_checkin_save('Good','Secret heavy','Secret help','Thankful');
  assert public.my_checkins()::text ~ 'Secret heavy';
  perform set_config('request.jwt.claim.sub',b::text,true);
  assert (select count(*) from public.couple_checkins)=0;
  payload:=public.my_checkins_shared();
  assert payload::text ~ 'Legacy feeling';
  assert payload::text !~ 'Secret|Thankful|Good';
  perform set_config('request.jwt.claim.sub',a::text,true);
  perform public.my_checkin_set_share(e,'appreciation',true);
  perform public.my_checkin_set_share(e,'appreciation',true);
  -- A stale legacy client cannot broaden consent.
  perform public.couple_checkin_share(e,true);
  perform set_config('request.jwt.claim.sub',b::text,true);
  payload:=public.my_checkins_shared();
  assert payload::text ~ 'Thankful';
  assert payload::text !~ 'Secret|Good';
  assert public.couple_checkins_shared()::text !~ 'Secret|Good|Thankful';
  begin
    perform public.my_checkin_set_share(e,'help',true);
    raise exception 'partner changed consent';
  exception when others then if sqlerrm <> 'Check-in not found' then raise; end if; end;
  perform set_config('request.jwt.claim.sub',a::text,true);
  perform public.my_checkin_set_share(e,'appreciation',false);
  perform public.my_checkin_set_share(legacy,'help',false);
  assert public.my_checkins()::text ~ 'Thankful';
  perform set_config('request.jwt.claim.sub',b::text,true);
  payload:=public.my_checkins_shared();
  assert payload::text ~ 'Legacy feeling';
  assert payload::text !~ 'Legacy help|Thankful|Secret';
  perform set_config('request.jwt.claim.sub',outsider::text,true);
  assert public.my_checkins_shared()='[]'::jsonb;
  solo:=public.my_checkin_save(null,'Solo heavy',null,null);
  assert public.my_checkins()::text ~ 'Solo heavy';
  begin
    perform public.my_checkin_set_share(solo,'heavy',true);
    raise exception 'unconnected share allowed';
  exception when others then if sqlerrm <> 'Companion connection required' then raise; end if; end;
  execute 'reset role';
  assert (select count(*) from public.xp_ledger)=xp_before;
  assert (select count(*) from public.relationship_heart_credits)=hearts_before;
end $$;
rollback;
select 'private checkin responses smoke passed' as result;
