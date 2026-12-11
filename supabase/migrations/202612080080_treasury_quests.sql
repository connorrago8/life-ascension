-- Treasury rule engine (TEST first). The rows below are generic starter settings;
-- personal thresholds, account labels, transactions, balances, and notes live per owner.
-- Revert with supabase/rollbacks/202612080080_treasury_quests_down.sql.

create table public.treasury_quest_defs (
  owner_id uuid not null references auth.users(id) on delete cascade,
  quest_key text not null check (quest_key ~ '^[a-z][a-z0-9_]{1,39}$'),
  name text not null check (char_length(btrim(name)) between 1 and 80),
  description text not null default '' check (char_length(description) <= 500),
  active boolean not null default true,
  cadence text not null check (cadence in ('daily','weekly','monthly','event')),
  rule_type text not null check (rule_type in (
    'no_activity_in','spend_under','balance_up','balance_down','paid_by_due',
    'milestone','new_recurring_charge','balance_below'
  )),
  params jsonb not null default '{}'::jsonb check (pg_catalog.jsonb_typeof(params) = 'object' and pg_catalog.octet_length(params::text) <= 10000),
  xp integer not null default 10 check (xp between 0 and 250),
  streak_bonus_xp integer not null default 0 check (streak_bonus_xp between 0 and 25),
  paused boolean not null default false,
  version integer not null default 1 check (version >= 1),
  updated_at timestamptz not null default pg_catalog.now(),
  primary key (owner_id, quest_key)
);

create table public.treasury_quest_change_log (
  id uuid primary key default pg_catalog.gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  quest_key text not null,
  request_id uuid not null,
  change_kind text not null check (change_kind in ('edit','undo')),
  old_definition jsonb,
  new_definition jsonb not null,
  created_at timestamptz not null default pg_catalog.now(),
  unique (owner_id, request_id)
);

create table public.treasury_quest_results (
  owner_id uuid not null references auth.users(id) on delete cascade,
  quest_key text not null,
  period_start date not null,
  period_end date not null,
  status text not null check (status in ('data_missing','pending_verification','matched','not_matched','paused')),
  xp_awarded integer not null default 0 check (xp_awarded >= 0),
  definition_version integer not null check (definition_version >= 1),
  quest_instance_id uuid references public.quest_instances(id) on delete set null,
  updated_at timestamptz not null default pg_catalog.now(),
  primary key (owner_id, quest_key, period_start),
  check (period_end >= period_start)
);

create table public.treasury_quest_cases (
  id uuid primary key default pg_catalog.gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  quest_key text not null,
  request_id uuid not null,
  reason_code text not null check (reason_code in ('wrong_category','missing_activity','unexpected_result','other')),
  created_at timestamptz not null default pg_catalog.now(),
  resolved_at timestamptz,
  unique (owner_id, request_id)
);

create table public.finance_account_snapshots (
  owner_id uuid not null references auth.users(id) on delete cascade,
  account_label text not null check (char_length(account_label) between 1 and 120),
  observed_on date not null,
  balance numeric(14,2) not null check (balance > -100000000 and balance < 100000000),
  source_request_id uuid not null,
  created_at timestamptz not null default pg_catalog.now(),
  primary key (owner_id, account_label, observed_on)
);

create table public.finance_treasury_sync_coverage (
  owner_id uuid not null references auth.users(id) on delete cascade,
  source_request_id uuid not null,
  date_from date not null,
  date_through date not null,
  account_labels text[] not null check (pg_catalog.cardinality(account_labels) > 0),
  recorded_at timestamptz not null default pg_catalog.now(),
  primary key (owner_id, source_request_id),
  foreign key (owner_id, source_request_id)
    references public.finance_import_log(owner_id, request_id) on delete cascade,
  check (date_through >= date_from)
);

create table public.treasury_monthly_notes (
  owner_id uuid not null references auth.users(id) on delete cascade,
  month_start date not null,
  note text not null check (char_length(note) between 1 and 1000),
  updated_at timestamptz not null default pg_catalog.now(),
  primary key (owner_id, month_start)
);

do $$
declare t text;
begin
  foreach t in array array[
    'treasury_quest_defs','treasury_quest_change_log','treasury_quest_results',
    'treasury_quest_cases','finance_account_snapshots','finance_treasury_sync_coverage','treasury_monthly_notes'
  ] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('alter table public.%I force row level security', t);
    execute format('revoke all on public.%I from public, anon, authenticated', t);
    execute format('grant select on public.%I to authenticated', t);
    execute format('create policy %I on public.%I for select to authenticated using ((select auth.uid()) = owner_id)', t || '_owner_read', t);
  end loop;
end $$;

create or replace function public.finance_treasury_seed_defaults()
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_owner uuid := auth.uid(); v_count integer;
begin
  if v_owner is null then raise exception 'Sign-in required'; end if;
  if public.finance_caller_is_companion() then raise exception 'Finance import is owner-only' using errcode = '42501'; end if;
  insert into public.treasury_quest_defs(owner_id,quest_key,name,description,active,cadence,rule_type,params,xp,streak_bonus_xp)
  select v_owner, x.key, x.name, x.description, true, x.cadence, x.rule_type, x.params, x.xp, x.streak_bonus_xp
  from (values
    ('gambling_free_day','Gambling-free day','No posted gambling outflow in the game day.','daily','no_activity_in','{"categories":["Gambling Deposits","Gambling Fees"],"keywords":["sportsbook","casino"]}'::jsonb,10,1),
    ('weekly_on_pace','Weekly on-pace flex spending','Stay under the chosen weekly flexible-spending pace.','weekly','spend_under','{"threshold":75,"categories":["Restaurants & Bars","Shopping","Entertainment","Travel","Cash & ATM","Rideshare"],"excludeCategories":["Groceries","Rent","Utilities","Medical","Education","Debt Payments","Credit Card Payment","Transfer"]}'::jsonb,15,1),
    ('quiet_day','Quiet day bonus','Earn a tier for a verified low-spend day.','daily','spend_under','{"categories":["Restaurants & Bars","Shopping","Entertainment","Travel","Cash & ATM","Rideshare"],"excludeCategories":["Groceries","Rent","Utilities","Medical","Education","Debt Payments","Credit Card Payment","Transfer"],"tiers":[{"threshold":25,"xp":15},{"threshold":75,"xp":10}]}'::jsonb,10,0),
    ('comeback_week','Comeback week','Return to the chosen weekly pace after a missed week.','weekly','spend_under','{"threshold":75,"requiresPreviousMiss":true}'::jsonb,15,0),
    ('never_miss_payment','Never Miss a Payment','Every configured bill is paid by its due date.','monthly','paid_by_due','{"billKeys":[]}'::jsonb,15,0),
    ('debt_down','Debt going down','Reduce a configured debt balance over the period.','monthly','balance_down','{"account":""}'::jsonb,15,1),
    ('savings_up','Savings going up','Increase a configured savings balance over the period.','monthly','balance_up','{"account":""}'::jsonb,15,1),
    ('goal_funds','Goal funds','Reach a configured private savings milestone.','monthly','milestone','{"account":"","milestones":[]}'::jsonb,20,0),
    ('subscription_audit','New subscription: keep or cancel?','Review a recurring charge found in synced activity.','event','new_recurring_charge','{"lookbackDays":30}'::jsonb,10,0),
    ('reserve_recovery','Reserve recovery','Rebuild the private reserve after it falls below its floor.','monthly','balance_up','{"account":"","floor":0,"recoveryFromFloor":true}'::jsonb,10,0)
  ) as x(key,name,description,cadence,rule_type,params,xp,streak_bonus_xp)
  on conflict(owner_id,quest_key) do nothing;
  get diagnostics v_count = row_count;
  return pg_catalog.jsonb_build_object('seeded',v_count);
end $$;
revoke all on function public.finance_treasury_seed_defaults() from public, anon;
grant execute on function public.finance_treasury_seed_defaults() to authenticated;

create or replace function public._treasury_definition_json(p_row public.treasury_quest_defs)
returns jsonb language sql immutable set search_path = '' as $$
  select pg_catalog.jsonb_build_object(
    'quest_key',($1).quest_key,'name',($1).name,'description',($1).description,
    'active',($1).active,'cadence',($1).cadence,'rule_type',($1).rule_type,
    'params',($1).params,'xp',($1).xp,'streak_bonus_xp',($1).streak_bonus_xp,
    'paused',($1).paused,'version',($1).version
  )
$$;
revoke all on function public._treasury_definition_json(public.treasury_quest_defs) from public, anon, authenticated;

create or replace function public.finance_treasury_save_definition(p_key text,p_definition jsonb,p_request_id uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_owner uuid := auth.uid(); v_old public.treasury_quest_defs%rowtype; v_new public.treasury_quest_defs%rowtype;
begin
  if v_owner is null or public.finance_caller_is_companion() then raise exception 'Finance import is owner-only' using errcode = '42501'; end if;
  if p_request_id is null or pg_catalog.jsonb_typeof(p_definition) <> 'object' then raise exception 'Invalid Treasury settings' using errcode = '22023'; end if;
  if pg_catalog.octet_length(p_definition::text) > 12000 then raise exception 'Treasury settings are too large' using errcode = '54000'; end if;
  perform public.finance_treasury_seed_defaults();
  select * into v_old from public.treasury_quest_defs where owner_id=v_owner and quest_key=p_key for update;
  if not found then raise exception 'Treasury quest not found' using errcode = '22023'; end if;
  if exists(select 1 from public.treasury_quest_change_log where owner_id=v_owner and request_id=p_request_id) then
    return pg_catalog.jsonb_build_object('already',true,'definition',public._treasury_definition_json(v_old));
  end if;
  if p_definition ? 'rule_type' and p_definition->>'rule_type' <> v_old.rule_type then raise exception 'Rule type cannot be changed' using errcode = '22023'; end if;
  update public.treasury_quest_defs set
    name=coalesce(p_definition->>'name',name),
    description=coalesce(p_definition->>'description',description),
    active=coalesce((p_definition->>'active')::boolean,active),
    cadence=coalesce(p_definition->>'cadence',cadence),
    params=coalesce(p_definition->'params',params),
    xp=coalesce((p_definition->>'xp')::integer,xp),
    streak_bonus_xp=coalesce((p_definition->>'streak_bonus_xp')::integer,streak_bonus_xp),
    paused=coalesce((p_definition->>'paused')::boolean,paused),
    version=version+1, updated_at=pg_catalog.now()
  where owner_id=v_owner and quest_key=p_key returning * into v_new;
  insert into public.treasury_quest_change_log(owner_id,quest_key,request_id,change_kind,old_definition,new_definition)
  values(v_owner,p_key,p_request_id,'edit',public._treasury_definition_json(v_old),public._treasury_definition_json(v_new));
  return pg_catalog.jsonb_build_object('already',false,'definition',public._treasury_definition_json(v_new));
end $$;
revoke all on function public.finance_treasury_save_definition(text,jsonb,uuid) from public, anon;
grant execute on function public.finance_treasury_save_definition(text,jsonb,uuid) to authenticated;

create or replace function public.finance_treasury_create_definition(p_definition jsonb,p_request_id uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_owner uuid := auth.uid(); v_key text; v_row public.treasury_quest_defs%rowtype;
begin
  if v_owner is null or public.finance_caller_is_companion() then raise exception 'Finance import is owner-only' using errcode = '42501'; end if;
  if p_request_id is null or pg_catalog.jsonb_typeof(p_definition) <> 'object' then raise exception 'Invalid Treasury settings' using errcode = '22023'; end if;
  v_key := p_definition->>'quest_key';
  if v_key is null or v_key !~ '^[a-z][a-z0-9_]{1,39}$'
    or p_definition->>'rule_type' not in ('no_activity_in','spend_under','balance_up','balance_down','paid_by_due','milestone','new_recurring_charge','balance_below')
    or p_definition->>'cadence' not in ('daily','weekly','monthly','event')
    or pg_catalog.jsonb_typeof(p_definition->'params') <> 'object'
    or pg_catalog.octet_length((p_definition->'params')::text) > 10000 then raise exception 'Invalid Treasury settings' using errcode = '22023'; end if;
  if exists(select 1 from public.treasury_quest_change_log where owner_id=v_owner and request_id=p_request_id) then
    select * into v_row from public.treasury_quest_defs where owner_id=v_owner and quest_key=v_key;
    return pg_catalog.jsonb_build_object('already',true,'definition',public._treasury_definition_json(v_row));
  end if;
  insert into public.treasury_quest_defs(owner_id,quest_key,name,description,active,cadence,rule_type,params,xp,streak_bonus_xp)
  values(v_owner,v_key,p_definition->>'name',coalesce(p_definition->>'description',''),coalesce((p_definition->>'active')::boolean,true),
    p_definition->>'cadence',p_definition->>'rule_type',p_definition->'params',coalesce((p_definition->>'xp')::integer,10),
    coalesce((p_definition->>'streak_bonus_xp')::integer,0)) returning * into v_row;
  insert into public.treasury_quest_change_log(owner_id,quest_key,request_id,change_kind,old_definition,new_definition)
  values(v_owner,v_key,p_request_id,'edit',null,public._treasury_definition_json(v_row));
  return pg_catalog.jsonb_build_object('already',false,'definition',public._treasury_definition_json(v_row));
end $$;
revoke all on function public.finance_treasury_create_definition(jsonb,uuid) from public, anon;
grant execute on function public.finance_treasury_create_definition(jsonb,uuid) to authenticated;

create or replace function public.finance_treasury_undo_change(p_change_id uuid,p_request_id uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_owner uuid := auth.uid(); v_change public.treasury_quest_change_log%rowtype; v_current public.treasury_quest_defs%rowtype; v_new public.treasury_quest_defs%rowtype;
begin
  if v_owner is null or p_request_id is null then raise exception 'Sign-in required'; end if;
  if exists(select 1 from public.treasury_quest_change_log where owner_id=v_owner and request_id=p_request_id) then
    return pg_catalog.jsonb_build_object('already',true);
  end if;
  select * into v_change from public.treasury_quest_change_log where id=p_change_id and owner_id=v_owner;
  if not found then raise exception 'Change cannot be undone' using errcode = '22023'; end if;
  select * into v_current from public.treasury_quest_defs where owner_id=v_owner and quest_key=v_change.quest_key for update;
  if v_change.old_definition is null then
    delete from public.treasury_quest_defs where owner_id=v_owner and quest_key=v_change.quest_key;
    insert into public.treasury_quest_change_log(owner_id,quest_key,request_id,change_kind,old_definition,new_definition)
    values(v_owner,v_change.quest_key,p_request_id,'undo',public._treasury_definition_json(v_current),'{}'::jsonb);
    return pg_catalog.jsonb_build_object('already',false,'undid',p_change_id,'deleted',true);
  end if;
  update public.treasury_quest_defs set
    name=v_change.old_definition->>'name',description=coalesce(v_change.old_definition->>'description',''),
    active=coalesce((v_change.old_definition->>'active')::boolean,true),cadence=v_change.old_definition->>'cadence',
    params=v_change.old_definition->'params',xp=coalesce((v_change.old_definition->>'xp')::integer,10),
    streak_bonus_xp=coalesce((v_change.old_definition->>'streak_bonus_xp')::integer,0),
    paused=coalesce((v_change.old_definition->>'paused')::boolean,false),version=version+1,updated_at=pg_catalog.now()
  where owner_id=v_owner and quest_key=v_change.quest_key returning * into v_new;
  insert into public.treasury_quest_change_log(owner_id,quest_key,request_id,change_kind,old_definition,new_definition)
  values(v_owner,v_change.quest_key,p_request_id,'undo',public._treasury_definition_json(v_current),public._treasury_definition_json(v_new));
  return pg_catalog.jsonb_build_object('already',false,'undid',p_change_id,'definition',public._treasury_definition_json(v_new));
end $$;
revoke all on function public.finance_treasury_undo_change(uuid,uuid) from public, anon;
grant execute on function public.finance_treasury_undo_change(uuid,uuid) to authenticated;

create or replace function public.finance_treasury_pause_quest(p_key text,p_reason text,p_request_id uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_owner uuid := auth.uid(); v_old public.treasury_quest_defs%rowtype; v_new public.treasury_quest_defs%rowtype;
begin
  if v_owner is null or p_request_id is null or p_reason not in ('wrong_category','missing_activity','unexpected_result','other') then raise exception 'Invalid review request' using errcode = '22023'; end if;
  select * into v_old from public.treasury_quest_defs where owner_id=v_owner and quest_key=p_key for update;
  if not found then raise exception 'Treasury quest not found' using errcode = '22023'; end if;
  insert into public.treasury_quest_cases(owner_id,quest_key,request_id,reason_code) values(v_owner,p_key,p_request_id,p_reason)
  on conflict(owner_id,request_id) do nothing;
  update public.treasury_quest_defs set paused=true,version=version+1,updated_at=pg_catalog.now()
  where owner_id=v_owner and quest_key=p_key returning * into v_new;
  insert into public.treasury_quest_change_log(owner_id,quest_key,request_id,change_kind,old_definition,new_definition)
  values(v_owner,p_key,pg_catalog.gen_random_uuid(),'edit',public._treasury_definition_json(v_old),public._treasury_definition_json(v_new));
  return pg_catalog.jsonb_build_object('paused',true,'version',v_new.version);
end $$;
revoke all on function public.finance_treasury_pause_quest(text,text,uuid) from public, anon;
grant execute on function public.finance_treasury_pause_quest(text,text,uuid) to authenticated;

create or replace function public.finance_treasury_save_monthly_note(p_month date,p_note text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_owner uuid := auth.uid(); v_month date := pg_catalog.date_trunc('month',p_month)::date;
begin
  if v_owner is null or public.finance_caller_is_companion() then raise exception 'Finance import is owner-only' using errcode = '42501'; end if;
  if p_note is null or char_length(p_note) not between 1 and 1000 then raise exception 'Invalid note' using errcode = '22023'; end if;
  insert into public.treasury_monthly_notes(owner_id,month_start,note,updated_at) values(v_owner,v_month,p_note,pg_catalog.now())
  on conflict(owner_id,month_start) do update set note=excluded.note,updated_at=excluded.updated_at;
  return pg_catalog.jsonb_build_object('saved',true);
end $$;
revoke all on function public.finance_treasury_save_monthly_note(date,text) from public, anon;
grant execute on function public.finance_treasury_save_monthly_note(date,text) to authenticated;

-- Only the private service-side Monarch reconciler may assert account/date coverage.
-- It must call this after the matching import committed and all designated accounts synced.
create or replace function public.finance_treasury_record_sync(
  p_owner uuid,p_request_id uuid,p_date_from date,p_date_through date,p_accounts text[],p_snapshots jsonb
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_role text := pg_catalog.current_setting('request.jwt.claim.role',true); v_item jsonb; v_label text; v_day date; v_balance numeric; v_accounts text[];
begin
  if v_role is distinct from 'service_role' then raise exception 'Service role required' using errcode = '42501'; end if;
  if p_owner is null or p_request_id is null or p_date_from is null or p_date_through is null or p_date_through < p_date_from
    or pg_catalog.cardinality(p_accounts) is null or pg_catalog.cardinality(p_accounts) = 0
    or pg_catalog.cardinality(p_accounts) > 50 or pg_catalog.jsonb_typeof(p_snapshots) <> 'array' then
    raise exception 'Invalid sync coverage' using errcode = '22023';
  end if;
  if not exists(select 1 from public.finance_import_log where owner_id=p_owner and request_id=p_request_id and source='monarch_mcp') then
    raise exception 'Import is not committed' using errcode = '22023';
  end if;
  select pg_catalog.array_agg(distinct public.finance_mask_account(label)) into v_accounts from pg_catalog.unnest(p_accounts) as u(label);
  if pg_catalog.cardinality(v_accounts) is null or pg_catalog.cardinality(v_accounts)=0 then raise exception 'Invalid sync coverage' using errcode = '22023'; end if;
  insert into public.finance_treasury_sync_coverage(owner_id,source_request_id,date_from,date_through,account_labels)
  values(p_owner,p_request_id,p_date_from,p_date_through,v_accounts)
  on conflict(owner_id,source_request_id) do update set date_from=excluded.date_from,date_through=excluded.date_through,account_labels=excluded.account_labels,recorded_at=pg_catalog.now();
  for v_item in select value from pg_catalog.jsonb_array_elements(p_snapshots) loop
    v_label := public.finance_mask_account(v_item->>'account_label');
    v_day := (v_item->>'observed_on')::date;
    v_balance := (v_item->>'balance')::numeric;
    if v_label = '' or v_day not between p_date_from and p_date_through or v_balance is null
      or v_balance <= -100000000 or v_balance >= 100000000 then raise exception 'Invalid account snapshot' using errcode = '22023'; end if;
    insert into public.finance_account_snapshots(owner_id,account_label,observed_on,balance,source_request_id)
    values(p_owner,v_label,v_day,v_balance,p_request_id)
    on conflict(owner_id,account_label,observed_on) do update set balance=excluded.balance,source_request_id=excluded.source_request_id;
  end loop;
  return pg_catalog.jsonb_build_object('coverage_recorded',true,'snapshot_count',pg_catalog.jsonb_array_length(p_snapshots));
end $$;
revoke all on function public.finance_treasury_record_sync(uuid,uuid,date,date,text[],jsonb) from public, anon, authenticated;
grant execute on function public.finance_treasury_record_sync(uuid,uuid,date,date,text[],jsonb) to service_role;

create or replace function public.finance_treasury_record_result(
  p_owner uuid,p_key text,p_period_start date,p_period_end date,p_status text,p_xp integer
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_role text := pg_catalog.current_setting('request.jwt.claim.role',true); v_def public.treasury_quest_defs%rowtype;
  v_existing public.treasury_quest_results%rowtype; v_quest uuid; v_instance uuid; v_ledger uuid; v_awarded integer := 0;
begin
  if v_role is distinct from 'service_role' then raise exception 'Service role required' using errcode = '42501'; end if;
  if p_owner is null or p_period_start is null or p_period_end is null or p_period_end < p_period_start
    or p_status not in ('data_missing','pending_verification','matched','not_matched','paused')
    or p_xp is null or p_xp < 0 or p_xp > 250 then raise exception 'Invalid Treasury result' using errcode = '22023'; end if;
  select * into v_def from public.treasury_quest_defs where owner_id=p_owner and quest_key=p_key;
  if not found then raise exception 'Treasury quest not found' using errcode = '22023'; end if;
  if v_def.paused or not v_def.active then p_status := 'paused'; p_xp := 0; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('treasury-result:'||p_owner::text||':'||p_key||':'||p_period_start::text,0));
  select * into v_existing from public.treasury_quest_results where owner_id=p_owner and quest_key=p_key and period_start=p_period_start for update;
  if not found then
    insert into public.treasury_quest_results(owner_id,quest_key,period_start,period_end,status,xp_awarded,definition_version)
    values(p_owner,p_key,p_period_start,p_period_end,p_status,0,v_def.version) returning * into v_existing;
  end if;
  if v_existing.xp_awarded > 0 then
    update public.treasury_quest_results set status=p_status,period_end=p_period_end,updated_at=pg_catalog.now()
    where owner_id=p_owner and quest_key=p_key and period_start=p_period_start;
    return pg_catalog.jsonb_build_object('status',p_status,'xp_awarded',0,'already',true);
  end if;
  if p_status='matched' and p_xp>0 then
    insert into public.quests(owner_id,title,domain,cadence,scheduled_for,quest_type,description)
    values(p_owner,v_def.name,'finance','once',p_period_end,'scheduled',v_def.description)
    returning id into v_quest;
    insert into public.quest_instances(owner_id,quest_id,due_date,status,completed_at)
    values(p_owner,v_quest,p_period_end,'completed',pg_catalog.now()) returning id into v_instance;
    insert into public.xp_ledger(owner_id,instance_id,amount,base_amount,streak_fire,first_of_day)
    values(p_owner,v_instance,p_xp,p_xp,0,true) on conflict(instance_id) do nothing returning id into v_ledger;
    if v_ledger is not null then
      insert into public.quest_events(owner_id,instance_id,event_type) values(p_owner,v_instance,'completed');
      v_awarded := p_xp;
    end if;
  end if;
  update public.treasury_quest_results set status=p_status,xp_awarded=greatest(xp_awarded,v_awarded),
    definition_version=v_def.version,quest_instance_id=coalesce(quest_instance_id,v_instance),updated_at=pg_catalog.now()
  where owner_id=p_owner and quest_key=p_key and period_start=p_period_start;
  return pg_catalog.jsonb_build_object('status',p_status,'xp_awarded',v_awarded,'already',v_awarded=0);
end $$;
revoke all on function public.finance_treasury_record_result(uuid,text,date,date,text,integer) from public, anon, authenticated;
grant execute on function public.finance_treasury_record_result(uuid,text,date,date,text,integer) to service_role;

create or replace function public.finance_treasury_list()
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_owner uuid := auth.uid();
begin
  if v_owner is null or public.finance_caller_is_companion() then raise exception 'Finance import is owner-only' using errcode = '42501'; end if;
  perform public.finance_treasury_seed_defaults();
  return pg_catalog.jsonb_build_object(
    'definitions',(select coalesce(pg_catalog.jsonb_agg(public._treasury_definition_json(d) order by d.quest_key),'[]'::jsonb) from public.treasury_quest_defs d where d.owner_id=v_owner),
    'changes',(select coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('id',c.id,'quest_key',c.quest_key,'kind',c.change_kind,'created_at',c.created_at,'old_definition',c.old_definition,'new_definition',c.new_definition) order by c.created_at desc),'[]'::jsonb) from (select * from public.treasury_quest_change_log where owner_id=v_owner order by created_at desc limit 50) c),
    'results',(select coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('quest_key',r.quest_key,'period_start',r.period_start,'status',r.status,'xp_awarded',r.xp_awarded) order by r.period_start desc),'[]'::jsonb) from (select * from public.treasury_quest_results where owner_id=v_owner order by period_start desc limit 50) r),
    'cases',(select coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('id',c.id,'quest_key',c.quest_key,'reason_code',c.reason_code,'created_at',c.created_at,'resolved_at',c.resolved_at) order by c.created_at desc),'[]'::jsonb) from (select * from public.treasury_quest_cases where owner_id=v_owner order by created_at desc limit 20) c),
    'monthly_note',(select pg_catalog.jsonb_build_object('month_start',n.month_start,'note',n.note,'updated_at',n.updated_at) from public.treasury_monthly_notes n where n.owner_id=v_owner order by n.month_start desc limit 1),
    'coverage',(select coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('date_from',c.date_from,'date_through',c.date_through) order by c.date_through desc),'[]'::jsonb) from (select * from public.finance_treasury_sync_coverage where owner_id=v_owner order by date_through desc limit 10) c)
  );
end $$;
revoke all on function public.finance_treasury_list() from public, anon;
grant execute on function public.finance_treasury_list() to authenticated;

notify pgrst, 'reload schema';
