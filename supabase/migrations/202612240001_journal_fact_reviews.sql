-- Additive, TEST first. Review metadata belongs to the journal owner.
-- Existing journal, quest and nutrition history is never updated by this migration.
create table public.journal_fact_reviews (
  entry_id uuid primary key references public.journal_entries(id) on delete cascade,
  owner_id uuid not null references auth.users(id) on delete cascade,
  facts jsonb not null check (jsonb_typeof(facts) = 'array'),
  nutrition_entry_ids uuid[] not null default '{}',
  confirmed_at timestamptz not null default now()
);
create index journal_fact_reviews_owner on public.journal_fact_reviews(owner_id, confirmed_at desc);
alter table public.journal_fact_reviews enable row level security;
create policy journal_fact_reviews_owner_read on public.journal_fact_reviews
  for select to authenticated using (owner_id = (select auth.uid()));
revoke all on public.journal_fact_reviews from public, anon, authenticated, service_role;
grant select on public.journal_fact_reviews to authenticated;

-- One atomic review per saved entry. A retry (including concurrent requests) returns
-- the original receipt. Meals go to the existing nutrition ledger, never a new diary.
-- No XP/quest changes or partner writes are permitted here.
create function public.journal_confirm_facts(p_entry uuid, p_facts jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  u uuid := auth.uid();
  existing public.journal_fact_reviews%rowtype;
  fact jsonb;
  meal jsonb;
  metadata jsonb := '[]'::jsonb;
  meal_ids uuid[] := '{}';
  receipt jsonb;
  original public.journal_entries%rowtype;
  seen_ids text[] := '{}';
  fact_id text;
  kind text;
  state text;
begin
  if u is null then raise exception 'Sign-in required' using errcode = '28000'; end if;
  select * into original from public.journal_entries where id=p_entry and owner_id=u for update;
  if not found then raise exception 'Entry not available' using errcode='42501'; end if;
  select * into existing from public.journal_fact_reviews where entry_id=p_entry and owner_id=u;
  if found then
    return jsonb_build_object('already',true,'facts',existing.facts,'nutrition_entry_ids',existing.nutrition_entry_ids,'xp_awarded',0);
  end if;
  if p_facts is null or jsonb_typeof(p_facts) <> 'array' or jsonb_array_length(p_facts)>60 or octet_length(p_facts::text)>150000 then
    raise exception 'Invalid review';
  end if;
  for fact in select value from jsonb_array_elements(p_facts) loop
    fact_id := fact->>'id';
    kind := fact->>'kind';
    state := fact->>'status';
    if fact_id is null or char_length(fact_id)>200 or fact_id=any(seen_ids)
       or kind is null or kind not in ('completion','meal','exercise','relationship','work','learning','wellbeing','spending','followup')
       or state is null or state not in ('reported','intention')
       or (kind='followup') <> (state='intention')
       or (state='reported' and fact->>'when'='future')
       or fact->>'title' is null or char_length(btrim(fact->>'title')) not between 1 and 300
       or coalesce(fact->>'when','') not in ('today','prior','future','unspecified') then
      raise exception 'Invalid fact';
    end if;
    seen_ids := array_append(seen_ids,fact_id);
    -- No raw clauses in review metadata. Keep only user-confirmed structured facts.
    metadata := metadata || jsonb_build_array(jsonb_build_object(
      'id',fact_id,'kind',kind,'title',case when kind='work' then 'Reported pharmacy activity' else btrim(fact->>'title') end,
      'status',state,'when',fact->>'when','quantity',fact->'quantity','unit',fact->'unit'));
    if kind='meal' then
      if state <> 'reported' or fact->>'when'='future' then raise exception 'Meal not reported eaten'; end if;
      if jsonb_typeof(coalesce(fact->'meals','[]'::jsonb)) <> 'array' then raise exception 'Invalid meal drafts'; end if;
      for meal in select value from jsonb_array_elements(coalesce(fact->'meals','[]'::jsonb)) loop
        if jsonb_typeof(meal->'items') <> 'array' or jsonb_array_length(meal->'items')=0 then raise exception 'Meal items required'; end if;
        receipt := public.confirm_nutrition_entry(
          gen_random_uuid(), (meal->>'diary_date')::date, meal->>'meal_label',
          'Confirmed from daily journal', null, meal->'items', null, null, 'text');
        meal_ids := array_append(meal_ids,(receipt->>'entry_id')::uuid);
      end loop;
    end if;
  end loop;
  insert into public.journal_fact_reviews(entry_id,owner_id,facts,nutrition_entry_ids) values(p_entry,u,metadata,meal_ids);
  return jsonb_build_object('already',false,'facts',metadata,'nutrition_entry_ids',meal_ids,'xp_awarded',0);
end $$;
revoke all on function public.journal_confirm_facts(uuid,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.journal_confirm_facts(uuid,jsonb) to authenticated;
notify pgrst, 'reload schema';
