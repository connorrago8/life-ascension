-- TEST only. Roll back all fixture rows. Requires two existing TEST auth identities.
begin;
do $$
declare u uuid; v uuid; e uuid; response jsonb; repeat_response jsonb; before_xp bigint; after_xp bigint; payload jsonb;
begin
  select id into u from auth.users order by id limit 1;
  select id into v from auth.users where id<>u order by id limit 1;
  assert u is not null and v is not null, 'two TEST identities required';
  select count(*) into before_xp from public.journal_completions;
  perform set_config('request.jwt.claim.sub',u::text,true);
  e := (public.journal_entry_save('Synthetic TEST fixture: I drank water and did five push-ups.')->>'id')::uuid;
  payload := jsonb_build_array(
    jsonb_build_object('id','exercise:1','kind','exercise','title','Push-ups','status','reported','when','today','quantity',5,'unit','reps'),
    jsonb_build_object('id','meal:1','kind','meal','title','Water','status','reported','when','today','meals',
      jsonb_build_array(jsonb_build_object('diary_date',public.quest_today(),'meal_label','Drink','items',
        jsonb_build_array(jsonb_build_object('name','Water','quantity',1,'unit','glass','calories',0,'protein_g',0,'carbs_g',0,'fat_g',0,'fiber_g',0,'fluid_oz',8,'source','generic','confidence','typical'))))));
  response := public.journal_confirm_facts(e,payload);
  assert response->>'already'='false' and response->>'xp_awarded'='0';
  assert jsonb_array_length(response->'nutrition_entry_ids')=1;
  repeat_response := public.journal_confirm_facts(e,payload);
  assert repeat_response->>'already'='true';
  assert response->'nutrition_entry_ids'=repeat_response->'nutrition_entry_ids', 'retry is idempotent';
  assert (select count(*) from public.journal_fact_reviews where entry_id=e)=1;
  assert (select body from public.journal_entries where id=e)='Synthetic TEST fixture: I drank water and did five push-ups.';
  assert (select count(*) from public.nutrition_entries where id=(response->'nutrition_entry_ids'->>0)::uuid)=1;
  select count(*) into after_xp from public.journal_completions;
  assert before_xp=after_xp, 'no journal quest awards';
  perform set_config('request.jwt.claim.sub',v::text,true);
  begin
    perform public.journal_confirm_facts(e,payload);
    raise exception 'cross-owner write accepted';
  exception when insufficient_privilege then null;
  end;
  -- Verify RLS using authenticated role for the other TEST identity.
  execute 'set local role authenticated';
  assert not exists(select 1 from public.journal_fact_reviews where entry_id=e), 'cross-owner read exposed';
  execute 'reset role';
end $$;
rollback;
