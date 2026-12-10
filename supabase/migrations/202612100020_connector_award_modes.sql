-- Server-owned connector controls. Enroll a new bridge owner in disabled mode
-- before issuing credentials. Existing integrations without a row keep their behavior.
create table private.connector_modes (
  owner_id uuid not null references auth.users(id) on delete cascade,
  connector text not null check (connector in ('sleep', 'finance')),
  mode text not null default 'disabled' check (mode in ('disabled', 'shadow', 'active')),
  activated_at timestamptz,
  primary key (owner_id, connector),
  check ((mode = 'active') = (activated_at is not null))
);
alter table private.connector_modes enable row level security;
revoke all on private.connector_modes from public, anon, authenticated, service_role;

-- Starting with the next Chicago game day avoids
-- awarding for evidence collected or periods started before activation.
create function private.connector_award_day(p_activation timestamptz)
returns date language sql stable set search_path = '' as $$
  select ((p_activation at time zone 'America/Chicago') - interval '5 hours')::date + 1
$$;
revoke all on function private.connector_award_day(timestamptz) from public, anon, authenticated, service_role;

create or replace function public.ingest_apple_health(
  p_token_hash text,
  p_request_id uuid,
  p_sleep_start timestamptz default null,
  p_sleep_end timestamptz default null,
  p_source text default null,
  p_sleep_source_name text default null
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_rec record;
  v_owner uuid;
  v_provided bytea;
  v_stored bytea;
  v_diff integer := 0;
  v_i integer;
  v_today date;
  v_hits integer;
  v_decision jsonb;
  v_game_day date;
  v_in_night boolean := false;
  v_credit boolean := false;
  v_sleep_name text;
  v_existing public.health_sleep_ingest%rowtype;
  v_lights jsonb;
  v_xp integer := 0;
  v_credited boolean := false;
  v_sleep jsonb := null;
  v_control private.connector_modes%rowtype;
begin
  if p_token_hash is null or p_token_hash !~ '^[0-9a-f]{64}$' or p_request_id is null then
    return jsonb_build_object('ok', false, 'error', 'unauthorized', 'xp_awarded', 0);
  end if;
  v_provided := pg_catalog.decode(p_token_hash, 'hex');
  select id, owner_id, token_hash, revoked_at into v_rec
    from public.health_ingest_tokens where token_hash = p_token_hash;
  if not found or v_rec.revoked_at is not null then
    for v_i in 0 .. pg_catalog.octet_length(v_provided) - 1 loop
      v_diff := v_diff | (pg_catalog.get_byte(v_provided, v_i) # pg_catalog.get_byte(v_provided, v_i));
    end loop;
    return jsonb_build_object('ok', false, 'error', 'unauthorized', 'xp_awarded', 0);
  end if;
  v_stored := pg_catalog.decode(v_rec.token_hash, 'hex');
  for v_i in 0 .. pg_catalog.octet_length(v_provided) - 1 loop
    v_diff := v_diff | (pg_catalog.get_byte(v_provided, v_i) # pg_catalog.get_byte(v_stored, v_i));
  end loop;
  if v_diff <> 0 then
    return jsonb_build_object('ok', false, 'error', 'unauthorized', 'xp_awarded', 0);
  end if;
  v_owner := v_rec.owner_id;
  select * into v_control from private.connector_modes
  where owner_id = v_owner and connector = 'sleep' for share;
  if v_control.mode = 'disabled' then
    return jsonb_build_object('ok', false, 'error', 'connector_disabled', 'xp_awarded', 0);
  end if;
  update public.health_ingest_tokens set last_used_at = pg_catalog.now() where id = v_rec.id and revoked_at is null;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('apple-health:' || v_owner::text, 0));
  delete from public.health_ingest_hits
    where owner_id = v_owner and hit_at < pg_catalog.now() - interval '2 days';
  insert into public.health_ingest_hits (owner_id) values (v_owner);
  select count(*) into v_hits from public.health_ingest_hits
    where owner_id = v_owner and hit_at > pg_catalog.now() - interval '1 hour';
  if v_hits > 30 then
    return jsonb_build_object('ok', false, 'error', 'rate_limited', 'xp_awarded', 0);
  end if;

  if p_sleep_start is null and p_sleep_end is null then
    return jsonb_build_object('ok', false, 'error', 'invalid', 'xp_awarded', 0);
  end if;
  if p_sleep_start is null or p_sleep_end is null or p_sleep_end <= p_sleep_start
     or p_sleep_end > p_sleep_start + interval '20 hours' or p_source is distinct from 'apple_health' then
    return jsonb_build_object('ok', false, 'error', 'invalid', 'xp_awarded', 0);
  end if;
  v_sleep_name := nullif(pg_catalog.btrim(coalesce(p_sleep_source_name, '')), '');
  if v_sleep_name is not null and v_sleep_name !~ '^[A-Za-z0-9][A-Za-z0-9 .()+&-]{0,39}$' then
    return jsonb_build_object('ok', false, 'error', 'invalid', 'xp_awarded', 0);
  end if;

  perform pg_catalog.set_config('request.jwt.claim.sub', v_owner::text, true);
  perform pg_catalog.set_config('request.jwt.claim.role', 'authenticated', true);
  v_today := public.quest_today();
  v_decision := public.apple_health_sleep_decision(p_sleep_start);
  v_game_day := (v_decision->>'game_day')::date;
  v_in_night := (v_decision->>'in_night')::boolean;
  v_credit := (v_decision->>'credit')::boolean and (
    v_control.mode is null or (
      v_control.mode = 'active' and v_game_day >= private.connector_award_day(v_control.activated_at)
    )
  );
  if v_in_night and (v_game_day > v_today or v_game_day < v_today - 2) then
    return jsonb_build_object('ok', false, 'error', 'old_night', 'xp_awarded', 0);
  end if;

  if v_in_night then
    select * into v_existing from public.health_sleep_ingest
      where owner_id = v_owner and (request_id = p_request_id or game_day = v_game_day)
      limit 1;
    if found then
      v_sleep := jsonb_build_object('game_day', v_existing.game_day, 'xp_awarded', 0, 'already', true, 'credited', false, 'receipt', null);
    else
      if v_credit then
        v_lights := public.record_lights_out(v_game_day, p_request_id);
        v_xp := coalesce((v_lights->>'xp_awarded')::integer, 0);
        v_credited := coalesce((v_lights->>'already')::boolean, true) is not true;
      end if;
      insert into public.health_sleep_ingest (
        owner_id, request_id, game_day, sleep_start, sleep_end, source, source_name, credited
      ) values (
        v_owner, p_request_id, v_game_day, p_sleep_start, p_sleep_end, 'apple_health', v_sleep_name, v_credited
      );
      v_sleep := jsonb_build_object(
        'game_day', v_game_day,
        'xp_awarded', v_xp,
        'already', not v_credited and v_credit,
        'credited', v_credited,
        'receipt', case when v_credited then
          case when v_sleep_name is null then 'Auto from Apple Health'
               else 'Auto from Apple Health (' || v_sleep_name || ')' end
          else null end
      );
    end if;
  else
    v_sleep := jsonb_build_object('game_day', v_game_day, 'xp_awarded', 0, 'already', false, 'credited', false, 'receipt', null);
  end if;

  return jsonb_build_object('ok', true, 'xp_awarded', v_xp, 'sleep', v_sleep);
exception
  when unique_violation then
    return jsonb_build_object('ok', true, 'xp_awarded', 0, 'sleep', jsonb_build_object('already', true, 'xp_awarded', 0, 'credited', false, 'receipt', null));
  when check_violation then
    return jsonb_build_object('ok', false, 'error', 'invalid', 'xp_awarded', 0);
  when others then
    if sqlerrm = 'Choose an eligible lights-out night' then
      return jsonb_build_object('ok', false, 'error', 'old_night', 'xp_awarded', 0);
    end if;
    raise;
end $$;


create or replace function public.import_monarch_transactions(
  p_token_hash text,
  p_request_id uuid,
  p_rows jsonb
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_owner uuid;
  v_revoked timestamptz;
  v_mode text;
begin
  if p_token_hash is null or p_token_hash !~ '^[0-9a-f]{64}$' then
    raise exception 'Invalid or revoked finance token' using errcode = '28000';
  end if;
  select owner_id, revoked_at into v_owner, v_revoked
  from public.finance_ingest_tokens
  where token_hash = p_token_hash;
  if v_owner is null or v_revoked is not null then
    raise exception 'Invalid or revoked finance token' using errcode = '28000';
  end if;
  select mode into v_mode from private.connector_modes
  where owner_id = v_owner and connector = 'finance' for share;
  if v_mode = 'disabled' then raise exception 'Finance connector is disabled' using errcode = '42501'; end if;
  perform pg_catalog.set_config('request.jwt.claim.sub', v_owner::text, true);
  perform pg_catalog.set_config('request.jwt.claim.role', 'authenticated', true);
  update public.finance_ingest_tokens
    set last_used_at = pg_catalog.now()
    where token_hash = p_token_hash and owner_id = v_owner;
  return public._finance_import(v_owner, 'monarch_mcp', p_request_id, p_rows);
end
$$;

create or replace function public._finance_verify_money(p_owner uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_today date;
  v_control private.connector_modes%rowtype;
  v_not_before date := '-infinity';
  v_import_after timestamptz := '-infinity';
  v_unknown jsonb := '{"status":"unknown","xp_awarded":0,"already":false}'::jsonb;
  v_prior date;
  v_week date;
  v_match boolean;
  v_window boolean;
  v_week_rows boolean;
  v_day boolean;
  v_spend boolean;
  v_payment jsonb;
  v_week_result jsonb;
  v_no_spend jsonb;
begin
  if auth.uid() is distinct from p_owner then raise exception 'Sign-in required'; end if;
  if public.finance_caller_is_companion() then
    raise exception 'Finance import is owner-only' using errcode = '42501';
  end if;
  select * into v_control from private.connector_modes
  where owner_id = p_owner and connector = 'finance' for share;
  if v_control.mode in ('disabled', 'shadow') then
    return jsonb_build_object('payment_posted',v_unknown,'week_spending',v_unknown,'no_spend_day',v_unknown);
  end if;
  if v_control.mode = 'active' then
    v_not_before := private.connector_award_day(v_control.activated_at);
    v_import_after := v_control.activated_at;
  end if;
  v_today := public.quest_today();
  v_prior := v_today - 1;
  v_week := public.quest_week_start(v_today);

  v_match := exists (
    select 1
    from public.finance_transactions t
    join public.finance_card_accounts c
      on c.owner_id = t.owner_id and c.verified and c.minimum_payment is not null
    where t.owner_id = p_owner
      and v_week >= v_not_before
      and t.created_at >= v_import_after
      and (v_control.mode is null or t.source = 'monarch_mcp')
      and t.pending = false
      and t.amount < 0
      and t.posted_on between v_week and v_today
      and t.account_label ~* 'checking|capital one 360|ally'
      and t.account_label !~* 'visa|mastercard|amex|discover|credit'
      and t.category !~* 'loan repayment|student loan|^rent$|^transfer$'
      and (t.merchant ilike '%' || c.issuer || '%' or t.category ilike '%' || c.issuer || '%')
      and -t.amount >= c.minimum_payment
  );
  v_window := exists (
    select 1 from public.finance_transactions
    where owner_id = p_owner and posted_on between v_week and v_today
      and v_week >= v_not_before and created_at >= v_import_after
  );
  if v_match then
    v_payment := public._finance_complete_template('payment_posted');
    perform public._finance_flag(p_owner, 'payment_posted', 'matched');
  elsif v_window then
    v_payment := pg_catalog.jsonb_build_object('status', 'needs_review', 'xp_awarded', 0, 'already', false);
  else
    v_payment := pg_catalog.jsonb_build_object('status', 'unknown', 'xp_awarded', 0, 'already', false);
  end if;

  v_week_rows := exists (
    select 1 from public.finance_transactions
    where owner_id = p_owner and pending = false and posted_on between v_week and v_today
      and v_week >= v_not_before and created_at >= v_import_after
      and public.finance_discretionary(category, amount, pending)
  );
  if not exists (
    select 1 from public.finance_transactions
    where owner_id = p_owner and posted_on between v_week and v_today
      and v_week >= v_not_before and created_at >= v_import_after
  ) then
    v_week_result := pg_catalog.jsonb_build_object('status', 'unknown', 'xp_awarded', 0, 'already', false);
  elsif v_week_rows then
    v_week_result := pg_catalog.jsonb_build_object('status', 'waiting', 'xp_awarded', 0, 'already', false);
  else
    v_week_result := pg_catalog.jsonb_build_object('status', 'unknown', 'xp_awarded', 0, 'already', false);
  end if;

  v_day := exists (
    select 1 from public.finance_transactions
    where owner_id = p_owner and pending = false and posted_on = v_prior
      and v_prior >= v_not_before and created_at >= v_import_after
  );
  v_spend := exists (
    select 1 from public.finance_transactions
    where owner_id = p_owner
      and public.finance_discretionary(category, amount, pending)
      and posted_on = v_prior
      and v_prior >= v_not_before and created_at >= v_import_after
  );
  -- A posted row alone cannot establish complete live coverage for a no-spend day.
  if v_control.mode = 'active' or not v_day then
    v_no_spend := pg_catalog.jsonb_build_object('status', 'unknown', 'xp_awarded', 0, 'already', false);
  elsif v_spend then
    v_no_spend := pg_catalog.jsonb_build_object('status', 'needs_review', 'xp_awarded', 0, 'already', false);
    perform public._finance_flag(p_owner, 'no_spend_day', 'needs_review');
  else
    v_no_spend := public._finance_complete_no_spend(v_prior);
    perform public._finance_flag(p_owner, 'no_spend_day', 'matched');
  end if;

  return pg_catalog.jsonb_build_object(
    'payment_posted', v_payment,
    'week_spending', v_week_result,
    'no_spend_day', v_no_spend
  );
end
$$;

create or replace function private.finance_treasury_record_result(
  p_owner uuid,p_key text,p_period_start date,p_period_end date,p_status text,p_xp integer
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_control private.connector_modes%rowtype; v_def public.treasury_quest_defs%rowtype;
  v_existing public.treasury_quest_results%rowtype; v_quest uuid; v_instance uuid; v_ledger uuid; v_awarded integer := 0;
begin
  if p_owner is null or p_period_start is null or p_period_end is null or p_period_end < p_period_start
    or p_status not in ('data_missing','pending_verification','matched','not_matched','paused')
    or p_xp is null or p_xp < 0 or p_xp > 250 then raise exception 'Invalid Treasury result' using errcode = '22023'; end if;
  select * into v_control from private.connector_modes
  where owner_id = p_owner and connector = 'finance' for share;
  if v_control.mode is not null and (
    v_control.mode <> 'active' or p_period_start < private.connector_award_day(v_control.activated_at)
  ) then
    return jsonb_build_object('status','shadow','xp_awarded',0,'already',false);
  end if;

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

notify pgrst, 'reload schema';
