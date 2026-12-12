-- Monarch direct sync + 3 Treasury money quests (Quiet Days, Payment Guardian, Subscription Hunter).
-- TEST first: njqwwimzrsunheehnnnt. Do not apply to production without Connor's approval.
-- Additive. Relaxes two check constraints (adds allowed values). Reverse with
-- supabase/rollbacks/202612110040_monarch_treasury_quests_down.sql.
-- XP goes through private.finance_treasury_record_result (connector-mode gate, once per
-- owner/quest/period, never negative). Thresholds are per-owner params in treasury_quest_defs.

create schema if not exists private;

create table private.monarch_connections (
  owner_id uuid primary key references auth.users(id) on delete cascade,
  token_ciphertext text not null check (token_ciphertext ~ '^v1\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$' and length(token_ciphertext) <= 8000),
  fixture boolean not null default false,
  connected_at timestamptz not null default pg_catalog.now(),
  updated_at timestamptz not null default pg_catalog.now()
);
alter table private.monarch_connections enable row level security;
revoke all on private.monarch_connections from public, anon, authenticated, service_role;

create table public.finance_synced_bills (
  owner_id uuid not null references auth.users(id) on delete cascade,
  bill_key text not null check (char_length(bill_key) between 1 and 200),
  label text not null check (char_length(label) between 1 and 120),
  match_text text not null check (char_length(match_text) between 1 and 120),
  due_on date not null,
  minimum numeric(14,2) check (minimum is null or (minimum >= 0 and minimum < 100000000)),
  paid_on date,
  source_request_id uuid not null,
  updated_at timestamptz not null default pg_catalog.now(),
  primary key (owner_id, bill_key, due_on)
);

create table public.finance_subscription_reviews (
  owner_id uuid not null references auth.users(id) on delete cascade,
  merchant_key text not null check (char_length(merchant_key) between 1 and 200),
  month_start date not null,
  decision text not null check (decision in ('keep','cancel','investigate')),
  reviewed_at timestamptz not null default pg_catalog.now(),
  primary key (owner_id, merchant_key, month_start)
);

do $$
declare t text;
begin
  foreach t in array array['finance_synced_bills','finance_subscription_reviews'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('alter table public.%I force row level security', t);
    execute format('revoke all on public.%I from public, anon, authenticated', t);
    execute format('grant select on public.%I to authenticated', t);
    execute format('create policy %I on public.%I for select to authenticated using ((select auth.uid()) = owner_id and not public.finance_caller_is_companion())', t || '_owner_read', t);
  end loop;
end $$;

alter table public.finance_monarch_sync_status drop constraint if exists finance_monarch_sync_status_last_error_check;
alter table public.finance_monarch_sync_status add constraint finance_monarch_sync_status_last_error_check
  check (last_error in ('sign_in_required','source_failed','import_failed','connector_disabled','not_configured'));

create function private.money_quest_seed(p_owner uuid) returns void
language sql security definer set search_path = '' as $$
  insert into public.treasury_quest_defs(owner_id,quest_key,name,description,active,cadence,rule_type,params,xp,streak_bonus_xp)
  values
    (p_owner,'quiet_days','Quiet Days','A closed game day with no discretionary spending in synced Monarch data.',true,'daily','spend_under',
      '{"maxDiscretionary":0,"lookbackDays":7,"excludeCategories":["Groceries","Gas","Medical","Utilities","Insurance"]}'::jsonb,10,0),
    (p_owner,'payment_guardian','Payment Guardian','Every bill or card payment due that day was paid on time.',true,'event','paid_by_due',
      '{"graceDays":0,"matchWindowDays":25,"lookbackDays":35}'::jsonb,15,0),
    (p_owner,'subscription_hunter','Subscription Hunter','Review a recurring charge this month: Keep, Cancel or Investigate.',true,'monthly','new_recurring_charge',
      '{"lookbackDays":100,"minCharges":2,"minIntervalDays":25,"maxIntervalDays":35,"amountTolerancePct":20,"reviewsPerMonth":1}'::jsonb,10,0)
  on conflict (owner_id, quest_key) do nothing
$$;
revoke all on function private.money_quest_seed(uuid) from public, anon, authenticated, service_role;

create function private.money_num(p jsonb, k text, d numeric) returns numeric
language sql immutable set search_path = '' as $$
  select case when pg_catalog.jsonb_typeof(p->k) = 'number' then (p->>k)::numeric else d end
$$;
revoke all on function private.money_num(jsonb, text, numeric) from public, anon, authenticated, service_role;

create function private.money_covered(p_owner uuid, p_from date, p_through date) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.finance_treasury_sync_coverage c
    join public.finance_import_log l on l.owner_id = c.owner_id and l.request_id = c.source_request_id and l.source = 'monarch_mcp'
    where c.owner_id = p_owner and c.date_from <= p_from and c.date_through >= p_through)
$$;
revoke all on function private.money_covered(uuid, date, date) from public, anon, authenticated, service_role;

-- Recurring charges in synced Monarch data (same merchant, steady interval and amount).
create function public.finance_detected_subscriptions() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v_owner uuid := auth.uid(); v_p jsonb; v_today date; v_month date;
begin
  if v_owner is null or public.finance_caller_is_companion() then raise exception 'Finance is owner-only' using errcode = '42501'; end if;
  select params into v_p from public.treasury_quest_defs where owner_id = v_owner and quest_key = 'subscription_hunter';
  v_p := coalesce(v_p, '{}'::jsonb);
  v_today := public.quest_today();
  v_month := pg_catalog.date_trunc('month', v_today)::date;
  return coalesce((
    with tx as (
      select pg_catalog.lower(pg_catalog.btrim(merchant)) as mk, merchant, posted_on, -amount as amt
      from public.finance_transactions
      where owner_id = v_owner and source = 'monarch_mcp' and not pending and amount < 0
        and posted_on >= v_today - private.money_num(v_p,'lookbackDays',100)::int
        and public.finance_discretionary(category, amount, pending)
    ), seq as (
      select mk, merchant, posted_on, amt,
        posted_on - pg_catalog.lag(posted_on) over (partition by mk order by posted_on) as gap
      from tx
    ), agg as (
      select mk, max(merchant) as label, count(*) as charges, max(posted_on) as last_on,
        pg_catalog.round(avg(amt), 2) as typical, min(amt) as lo, max(amt) as hi,
        min(gap) filter (where gap is not null) as min_gap, max(gap) filter (where gap is not null) as max_gap
      from seq group by mk
    )
    select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
      'merchant_key', a.mk, 'label', a.label, 'charges', a.charges, 'last_on', a.last_on, 'typical', a.typical,
      'decision', r.decision) order by a.last_on desc)
    from agg a
    left join public.finance_subscription_reviews r on r.owner_id = v_owner and r.merchant_key = a.mk and r.month_start = v_month
    where a.charges >= private.money_num(v_p,'minCharges',2)
      and a.min_gap >= private.money_num(v_p,'minIntervalDays',25)
      and a.max_gap <= private.money_num(v_p,'maxIntervalDays',35)
      and a.hi <= a.lo * (1 + private.money_num(v_p,'amountTolerancePct',20) / 100)
  ), '[]'::jsonb);
end $$;

create function public.finance_money_quests_evaluate() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_owner uuid := auth.uid(); v_today date; v_def public.treasury_quest_defs%rowtype; v_p jsonb;
  v_d date; v_status text; v_spend numeric; v_r jsonb; v_xp integer := 0;
  v_quiet jsonb := '[]'::jsonb; v_pay jsonb := '[]'::jsonb; v_bill record; v_all boolean; v_month date; v_reviews integer;
begin
  if v_owner is null or public.finance_caller_is_companion() then raise exception 'Finance is owner-only' using errcode = '42501'; end if;
  perform private.money_quest_seed(v_owner);
  v_today := public.quest_today();

  -- Quiet Days: each closed game day with full Monarch coverage.
  select * into v_def from public.treasury_quest_defs where owner_id = v_owner and quest_key = 'quiet_days';
  v_p := v_def.params;
  for v_d in select g::date from pg_catalog.generate_series(v_today - least(greatest(private.money_num(v_p,'lookbackDays',7)::int,1),31), v_today - 1, interval '1 day') g loop
    if not private.money_covered(v_owner, v_d, v_d) then
      v_quiet := v_quiet || pg_catalog.jsonb_build_array(pg_catalog.jsonb_build_object('day', v_d, 'status', 'data_missing'));
      continue;
    end if;
    if exists (select 1 from public.finance_transactions where owner_id = v_owner and source = 'monarch_mcp' and posted_on = v_d and pending) then
      v_status := 'pending_verification';
    else
      select coalesce(sum(-amount), 0) into v_spend from public.finance_transactions t
      where t.owner_id = v_owner and t.source = 'monarch_mcp' and t.posted_on = v_d
        and public.finance_discretionary(t.category, t.amount, t.pending)
        and not exists (select 1 from pg_catalog.jsonb_array_elements_text(coalesce(v_p->'excludeCategories','[]'::jsonb)) e(c)
                        where pg_catalog.lower(t.category) = pg_catalog.lower(e.c));
      v_status := case when v_spend <= private.money_num(v_p,'maxDiscretionary',0) then 'matched' else 'not_matched' end;
    end if;
    v_r := private.finance_treasury_record_result(v_owner, 'quiet_days', v_d, v_d, v_status,
      case when v_status = 'matched' and not exists (select 1 from public.finance_no_spend_days n where n.owner_id = v_owner and n.game_day = v_d and n.xp_awarded > 0) then v_def.xp else 0 end);
    v_xp := v_xp + coalesce((v_r->>'xp_awarded')::int, 0);
    v_quiet := v_quiet || pg_catalog.jsonb_build_array(pg_catalog.jsonb_build_object('day', v_d, 'status', v_status, 'xp', coalesce((v_r->>'xp_awarded')::int,0)));
  end loop;

  -- Payment Guardian: every synced bill due that day paid by due date + grace.
  select * into v_def from public.treasury_quest_defs where owner_id = v_owner and quest_key = 'payment_guardian';
  v_p := v_def.params;
  for v_bill in
    select due_on from public.finance_synced_bills
    where owner_id = v_owner
      and due_on >= v_today - least(private.money_num(v_p,'lookbackDays',35)::int, 62)
      and due_on + private.money_num(v_p,'graceDays',0)::int <= v_today - 1
    group by due_on order by due_on
  loop
    if not private.money_covered(v_owner, v_bill.due_on, v_bill.due_on + private.money_num(v_p,'graceDays',0)::int) then continue; end if;
    select bool_and(b.paid_on is not null and b.paid_on <= b.due_on + private.money_num(v_p,'graceDays',0)::int
      or exists (select 1 from public.finance_transactions t
        where t.owner_id = v_owner and t.source = 'monarch_mcp' and not t.pending and t.amount < 0
          and t.posted_on between b.due_on - private.money_num(v_p,'matchWindowDays',25)::int and b.due_on + private.money_num(v_p,'graceDays',0)::int
          and -t.amount >= coalesce(b.minimum, 0.01)
          and (pg_catalog.strpos(pg_catalog.lower(t.merchant), pg_catalog.lower(b.match_text)) > 0
               or pg_catalog.strpos(pg_catalog.lower(t.category), pg_catalog.lower(b.match_text)) > 0)))
      into v_all from public.finance_synced_bills b where b.owner_id = v_owner and b.due_on = v_bill.due_on;
    v_status := case when v_all then 'matched' else 'not_matched' end;
    v_r := private.finance_treasury_record_result(v_owner, 'payment_guardian', v_bill.due_on, v_bill.due_on, v_status, case when v_all then v_def.xp else 0 end);
    v_xp := v_xp + coalesce((v_r->>'xp_awarded')::int, 0);
    v_pay := v_pay || pg_catalog.jsonb_build_array(pg_catalog.jsonb_build_object('due_on', v_bill.due_on, 'status', v_status, 'xp', coalesce((v_r->>'xp_awarded')::int,0)));
  end loop;

  v_month := pg_catalog.date_trunc('month', v_today)::date;
  select count(*) into v_reviews from public.finance_subscription_reviews where owner_id = v_owner and month_start = v_month;
  return pg_catalog.jsonb_build_object('today', v_today, 'xp_awarded', v_xp, 'quiet_days', v_quiet, 'payment_guardian', v_pay,
    'upcoming_bills', (select count(*) from public.finance_synced_bills where owner_id = v_owner and due_on >= v_today),
    'subscription_hunter', pg_catalog.jsonb_build_object('reviewed_this_month', v_reviews,
      'rewarded', exists (select 1 from public.treasury_quest_results where owner_id = v_owner and quest_key = 'subscription_hunter' and period_start = v_month and xp_awarded > 0)),
    'results', (select coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('quest_key', r.quest_key, 'period_start', r.period_start, 'status', r.status, 'xp_awarded', r.xp_awarded) order by r.period_start desc), '[]'::jsonb)
      from (select * from public.treasury_quest_results where owner_id = v_owner and quest_key in ('quiet_days','payment_guardian','subscription_hunter') order by period_start desc limit 40) r));
end $$;

create function public.finance_subscription_review(p_merchant_key text, p_decision text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_owner uuid := auth.uid(); v_today date; v_month date; v_def public.treasury_quest_defs%rowtype; v_count integer; v_r jsonb;
begin
  if v_owner is null or public.finance_caller_is_companion() then raise exception 'Finance is owner-only' using errcode = '42501'; end if;
  if p_decision is null or p_decision not in ('keep','cancel','investigate') then raise exception 'Invalid decision' using errcode = '22023'; end if;
  perform private.money_quest_seed(v_owner);
  if not exists (select 1 from pg_catalog.jsonb_array_elements(public.finance_detected_subscriptions()) e where e->>'merchant_key' = p_merchant_key) then
    raise exception 'Not a detected recurring charge' using errcode = '22023';
  end if;
  v_today := public.quest_today();
  v_month := pg_catalog.date_trunc('month', v_today)::date;
  insert into public.finance_subscription_reviews(owner_id, merchant_key, month_start, decision)
  values (v_owner, p_merchant_key, v_month, p_decision)
  on conflict (owner_id, merchant_key, month_start) do update set decision = excluded.decision, reviewed_at = pg_catalog.now();
  select * into v_def from public.treasury_quest_defs where owner_id = v_owner and quest_key = 'subscription_hunter';
  select count(*) into v_count from public.finance_subscription_reviews where owner_id = v_owner and month_start = v_month;
  if v_count >= greatest(private.money_num(v_def.params,'reviewsPerMonth',1)::int, 1) then
    v_r := private.finance_treasury_record_result(v_owner, 'subscription_hunter', v_month, (v_month + interval '1 month' - interval '1 day')::date, 'matched', v_def.xp);
  end if;
  return pg_catalog.jsonb_build_object('ok', true, 'decision', p_decision, 'reviewed_this_month', v_count,
    'xp_awarded', coalesce((v_r->>'xp_awarded')::int, 0), 'status', coalesce(v_r->>'status', 'in_progress'));
end $$;

create function public.monarch_save_connection(p_token text, p_fixture boolean default false) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or public.finance_caller_is_companion() then raise exception 'Finance is owner-only' using errcode = '42501'; end if;
  insert into private.monarch_connections as c (owner_id, token_ciphertext, fixture) values (auth.uid(), p_token, coalesce(p_fixture, false))
  on conflict (owner_id) do update set token_ciphertext = excluded.token_ciphertext, fixture = excluded.fixture, updated_at = pg_catalog.now();
end $$;

create function public.monarch_connection() returns jsonb
language sql stable security definer set search_path = '' as $$
  select pg_catalog.jsonb_build_object('token', c.token_ciphertext, 'fixture', c.fixture)
  from private.monarch_connections c where c.owner_id = auth.uid() and not public.finance_caller_is_companion()
$$;

create function public.monarch_disconnect() returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Sign-in required' using errcode = '28000'; end if;
  delete from private.monarch_connections where owner_id = auth.uid();
end $$;

create function public.record_monarch_sync_error(p_error text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or public.finance_caller_is_companion() then raise exception 'Finance is owner-only' using errcode = '42501'; end if;
  if p_error not in ('sign_in_required','source_failed','import_failed','connector_disabled','not_configured') then raise exception 'Invalid sync error' using errcode = '22023'; end if;
  insert into public.finance_monarch_sync_status as s (owner_id, last_attempt_at, last_error) values (auth.uid(), pg_catalog.now(), p_error)
  on conflict (owner_id) do update set last_attempt_at = excluded.last_attempt_at, last_error = excluded.last_error;
end $$;

-- Direct Monarch sync from the signed-in owner's server route. Stores rows through the existing
-- importer, records date/account coverage and bills, then runs the money quest evaluator.
create function public.ingest_monarch_sync(
  p_request_id uuid, p_rows jsonb, p_date_from date, p_date_through date, p_accounts text[], p_bills jsonb, p_report jsonb
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_owner uuid := auth.uid(); v_mode text; v_import jsonb; v_today date; v_b jsonb; v_accounts text[]; v_eval jsonb;
begin
  if v_owner is null or public.finance_caller_is_companion() then raise exception 'Finance is owner-only' using errcode = '42501'; end if;
  select mode into v_mode from private.connector_modes where owner_id = v_owner and connector = 'finance';
  if v_mode = 'disabled' then
    perform public.record_monarch_sync_error('connector_disabled');
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'connector_disabled', 'xp_awarded', 0);
  end if;
  v_today := public.quest_today();
  if p_request_id is null or p_date_from is null or p_date_through is null or p_date_through < p_date_from
    or p_date_through - p_date_from > 120 or p_date_through > v_today + 1
    or pg_catalog.cardinality(p_accounts) is null or pg_catalog.cardinality(p_accounts) not between 1 and 50
    or pg_catalog.jsonb_typeof(coalesce(p_bills, '[]'::jsonb)) <> 'array' or pg_catalog.jsonb_array_length(coalesce(p_bills, '[]'::jsonb)) > 100
    or (p_report is not null and (pg_catalog.jsonb_typeof(p_report) <> 'object' or pg_catalog.octet_length(p_report::text) > 2000)) then
    raise exception 'Invalid Monarch sync' using errcode = '22023';
  end if;
  v_import := public._finance_import(v_owner, 'monarch_mcp', p_request_id, p_rows);
  select pg_catalog.array_agg(distinct public.finance_mask_account(a)) into v_accounts from pg_catalog.unnest(p_accounts) a;
  insert into public.finance_treasury_sync_coverage(owner_id, source_request_id, date_from, date_through, account_labels)
  values (v_owner, p_request_id, p_date_from, p_date_through, v_accounts)
  on conflict (owner_id, source_request_id) do nothing;
  for v_b in select value from pg_catalog.jsonb_array_elements(coalesce(p_bills, '[]'::jsonb)) loop
    insert into public.finance_synced_bills as s (owner_id, bill_key, label, match_text, due_on, minimum, paid_on, source_request_id)
    values (v_owner, pg_catalog.left(v_b->>'id', 200), pg_catalog.left(coalesce(nullif(pg_catalog.btrim(v_b->>'label'),''),'Bill'), 120),
      pg_catalog.left(coalesce(nullif(pg_catalog.btrim(v_b->>'match'),''), v_b->>'label'), 120),
      (v_b->>'due_on')::date, nullif(v_b->>'minimum','')::numeric, nullif(v_b->>'paid_on','')::date, p_request_id)
    on conflict (owner_id, bill_key, due_on) do update set label = excluded.label, match_text = excluded.match_text,
      minimum = excluded.minimum, paid_on = coalesce(excluded.paid_on, s.paid_on), source_request_id = excluded.source_request_id, updated_at = pg_catalog.now();
  end loop;
  insert into public.finance_monarch_sync_status as s (owner_id, last_attempt_at, last_success_at, inserted, updated, last_error, report)
  values (v_owner, pg_catalog.now(), pg_catalog.now(), (v_import->>'inserted')::int, (v_import->>'updated')::int, null, p_report)
  on conflict (owner_id) do update set last_attempt_at = excluded.last_attempt_at, last_success_at = excluded.last_success_at,
    inserted = excluded.inserted, updated = excluded.updated, last_error = null, report = coalesce(excluded.report, s.report);
  v_eval := public.finance_money_quests_evaluate();
  return pg_catalog.jsonb_build_object('ok', true, 'inserted', v_import->'inserted', 'updated', v_import->'updated',
    'unchanged', v_import->'unchanged', 'xp_awarded', coalesce((v_eval->>'xp_awarded')::int, 0), 'mode', coalesce(v_mode, 'default'));
end $$;

create or replace function public.connector_sync_overview() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_owner uuid := auth.uid();
  v_out jsonb := '[]'::jsonb;
  v_conn boolean;
  v_mode text;
  v_fmode text;
  v_s public.connector_sync_status%rowtype;
  v_tok timestamptz;
  v_has_tok boolean;
  v_direct boolean;
  v_m public.finance_monarch_sync_status%rowtype;
begin
  if v_owner is null then raise exception 'Sign-in required' using errcode = '28000'; end if;
  v_conn := exists (select 1 from private.oura_connections where owner_id = v_owner);
  select mode into v_mode from private.connector_modes where owner_id = v_owner and connector = 'sleep';
  select * into v_s from public.connector_sync_status where owner_id = v_owner and connector = 'oura';
  v_out := v_out || pg_catalog.jsonb_build_array(pg_catalog.jsonb_build_object(
    'connector', 'oura', 'label', 'Oura', 'connected', v_conn, 'can_sync', v_conn,
    'status', case when not v_conn then 'not_connected' when v_s.last_error is not null then 'error'
      when v_s.last_success_at is not null then 'ok' else 'pending' end,
    'last_synced_at', v_s.last_success_at, 'last_attempt_at', v_s.last_attempt_at, 'error', v_s.last_error,
    'rewards', case coalesce(v_mode, 'default') when 'disabled' then 'off' when 'shadow' then 'shadow' else 'on' end));

  select max(last_used_at), bool_or(true) into v_tok, v_has_tok
    from public.health_ingest_tokens where owner_id = v_owner and revoked_at is null;
  v_out := v_out || pg_catalog.jsonb_build_array(pg_catalog.jsonb_build_object(
    'connector', 'apple_health', 'label', 'Apple Health', 'connected', coalesce(v_has_tok, false), 'can_sync', false,
    'status', case when not coalesce(v_has_tok, false) then 'not_connected' when v_tok is null then 'pending' else 'ok' end,
    'last_synced_at', v_tok, 'last_attempt_at', v_tok, 'error', null,
    'rewards', case coalesce(v_mode, 'default') when 'disabled' then 'off' when 'shadow' then 'shadow' else 'on' end));

  if not public.finance_caller_is_companion() then
    v_has_tok := exists (select 1 from public.finance_ingest_tokens where owner_id = v_owner and revoked_at is null);
    v_direct := exists (select 1 from private.monarch_connections where owner_id = v_owner);
    select mode into v_fmode from private.connector_modes where owner_id = v_owner and connector = 'finance';
    select * into v_m from public.finance_monarch_sync_status where owner_id = v_owner;
    v_out := v_out || pg_catalog.jsonb_build_array(pg_catalog.jsonb_build_object(
      'connector', 'monarch', 'label', 'Monarch', 'connected', v_direct or v_has_tok or v_m.owner_id is not null, 'can_sync', v_direct,
      'direct', v_direct,
      'status', case when not (v_direct or v_has_tok or v_m.owner_id is not null) then 'not_connected'
        when v_m.last_error is not null then 'error' when v_m.last_success_at is not null then 'ok' else 'pending' end,
      'last_synced_at', v_m.last_success_at, 'last_attempt_at', v_m.last_attempt_at, 'error', v_m.last_error,
      'rewards', case coalesce(v_fmode, 'default') when 'disabled' then 'off' when 'shadow' then 'shadow' else 'on' end));
  end if;
  return v_out;
end $$;

revoke all on function public.finance_detected_subscriptions() from public, anon;
revoke all on function public.finance_money_quests_evaluate() from public, anon;
revoke all on function public.finance_subscription_review(text, text) from public, anon;
revoke all on function public.monarch_save_connection(text, boolean) from public, anon;
revoke all on function public.monarch_connection() from public, anon;
revoke all on function public.monarch_disconnect() from public, anon;
revoke all on function public.record_monarch_sync_error(text) from public, anon;
revoke all on function public.ingest_monarch_sync(uuid, jsonb, date, date, text[], jsonb, jsonb) from public, anon;
grant execute on function public.finance_detected_subscriptions() to authenticated;
grant execute on function public.finance_money_quests_evaluate() to authenticated;
grant execute on function public.finance_subscription_review(text, text) to authenticated;
grant execute on function public.monarch_save_connection(text, boolean) to authenticated;
grant execute on function public.monarch_connection() to authenticated;
grant execute on function public.monarch_disconnect() to authenticated;
grant execute on function public.record_monarch_sync_error(text) to authenticated;
grant execute on function public.ingest_monarch_sync(uuid, jsonb, date, date, text[], jsonb, jsonb) to authenticated;

notify pgrst, 'reload schema';
