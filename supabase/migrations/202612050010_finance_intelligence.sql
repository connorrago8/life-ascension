-- Finance intelligence. TEST project njqwwimzrsunheehnnnt only.
-- Do not apply to production. Does not delete quests, instances, or xp_ledger rows.
-- Amounts stay on finance_transactions. This file stores rule config and award keys only.
-- Reverse with supabase/rollbacks/202612050010_finance_intelligence_down.sql.

create table if not exists public.finance_xp_awards (
  owner_id uuid not null references auth.users(id) on delete cascade,
  rule_id text not null check (char_length(rule_id) between 1 and 40),
  period_key text not null check (char_length(period_key) between 1 and 40),
  fingerprint text not null check (char_length(fingerprint) between 1 and 200),
  xp integer not null check (xp >= 0),
  created_at timestamptz not null default pg_catalog.now(),
  primary key (owner_id, rule_id, period_key, fingerprint)
);

create table if not exists public.finance_card_accounts (
  id uuid primary key default pg_catalog.gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  issuer text not null check (char_length(btrim(issuer)) between 1 and 40),
  apr numeric(6,3) check (apr is null or (apr >= 0 and apr <= 100)),
  minimum_payment numeric(14,2) check (minimum_payment is null or minimum_payment >= 0),
  due_day integer check (due_day is null or due_day between 1 and 31),
  promo_expires date,
  verified boolean not null default false,
  created_at timestamptz not null default pg_catalog.now()
);

create table if not exists public.finance_week_reviews (
  owner_id uuid not null references auth.users(id) on delete cascade,
  week_start date not null,
  reviewed_at timestamptz not null default pg_catalog.now(),
  primary key (owner_id, week_start)
);

alter table public.finance_xp_awards enable row level security;
alter table public.finance_card_accounts enable row level security;
alter table public.finance_week_reviews enable row level security;
alter table public.finance_xp_awards force row level security;
alter table public.finance_card_accounts force row level security;
alter table public.finance_week_reviews force row level security;

revoke all on public.finance_xp_awards, public.finance_card_accounts, public.finance_week_reviews from public, anon, authenticated;
grant select on public.finance_xp_awards, public.finance_card_accounts, public.finance_week_reviews to authenticated;

drop policy if exists finance_xp_awards_owner_read on public.finance_xp_awards;
create policy finance_xp_awards_owner_read on public.finance_xp_awards
  for select to authenticated using ((select auth.uid()) = owner_id);
drop policy if exists finance_card_accounts_owner_read on public.finance_card_accounts;
create policy finance_card_accounts_owner_read on public.finance_card_accounts
  for select to authenticated using ((select auth.uid()) = owner_id);
drop policy if exists finance_week_reviews_owner_read on public.finance_week_reviews;
create policy finance_week_reviews_owner_read on public.finance_week_reviews
  for select to authenticated using ((select auth.uid()) = owner_id);

create or replace function public.finance_grant_award(
  p_owner uuid, p_rule text, p_period text, p_fingerprint text, p_xp integer
) returns integer
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_xp is null or p_xp <= 0 then return 0; end if;
  insert into public.finance_xp_awards (owner_id, rule_id, period_key, fingerprint, xp)
  values (p_owner, p_rule, p_period, p_fingerprint, p_xp)
  on conflict (owner_id, rule_id, period_key, fingerprint) do nothing;
  if found then return p_xp; end if;
  return 0;
end $$;
revoke all on function public.finance_grant_award(uuid, text, text, text, integer) from public, anon, authenticated;

create or replace function public.finance_discretionary(p_category text, p_amount numeric, p_pending boolean)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select p_pending is not true
    and p_amount < 0
    and p_category !~* 'credit card payment|loan repayment|student loan|^rent$|^transfer$|paycheck|other income|interest'
$$;
revoke all on function public.finance_discretionary(text, numeric, boolean) from public, anon, authenticated;

create or replace function public._finance_verify_money(p_owner uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_today date;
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
  v_today := public.quest_today();
  v_prior := v_today - 1;
  v_week := public.quest_week_start(v_today);

  v_match := exists (
    select 1
    from public.finance_transactions t
    join public.finance_card_accounts c
      on c.owner_id = t.owner_id and c.verified and c.minimum_payment is not null
    where t.owner_id = p_owner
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
      and public.finance_discretionary(category, amount, pending)
  );
  if not exists (
    select 1 from public.finance_transactions
    where owner_id = p_owner and posted_on between v_week and v_today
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
  );
  v_spend := exists (
    select 1 from public.finance_transactions
    where owner_id = p_owner
      and public.finance_discretionary(category, amount, pending)
      and posted_on = v_prior
  );
  if not v_day then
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
revoke all on function public._finance_verify_money(uuid) from public, anon, authenticated;

create or replace function public.finance_mark_week_reviewed()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_owner uuid := auth.uid();
  v_week date;
  v_xp integer;
begin
  if v_owner is null then raise exception 'Sign-in required'; end if;
  if public.finance_caller_is_companion() then
    raise exception 'Finance import is owner-only' using errcode = '42501';
  end if;
  v_week := public.quest_week_start(public.quest_today());
  insert into public.finance_week_reviews (owner_id, week_start)
  values (v_owner, v_week)
  on conflict (owner_id, week_start) do nothing;
  v_xp := public.finance_grant_award(v_owner, 'F12', v_week::text, 'reviewed', 10);
  return pg_catalog.jsonb_build_object('ok', true, 'week_start', v_week, 'xp_awarded', v_xp);
end
$$;
revoke all on function public.finance_mark_week_reviewed() from public, anon;
grant execute on function public.finance_mark_week_reviewed() to authenticated;

create or replace function public.finance_home_briefing()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_owner uuid := auth.uid();
  v_actions jsonb := '[]'::jsonb;
begin
  if v_owner is null or public.finance_caller_is_companion() then
    return pg_catalog.jsonb_build_object('actions', '[]'::jsonb, 'score', null, 'score_label', 'Insufficient data');
  end if;
  if not exists (select 1 from public.finance_card_accounts where owner_id = v_owner and verified and due_day is not null) then
    v_actions := v_actions || pg_catalog.jsonb_build_array('Confirm the payment due dates for your credit cards');
  end if;
  if exists (
    select 1 from public.finance_transactions
    where owner_id = v_owner and category ~* 'gambling deposit' and amount < 0
      and posted_on between public.quest_week_start(public.quest_today()) and public.quest_today()
  ) then
    v_actions := v_actions || pg_catalog.jsonb_build_array('Protect your money this week.');
  end if;
  if not exists (
    select 1 from public.finance_week_reviews
    where owner_id = v_owner and week_start = public.quest_week_start(public.quest_today())
  ) then
    v_actions := v_actions || pg_catalog.jsonb_build_array('Review last week’s spending and check your financial progress.');
  end if;
  return pg_catalog.jsonb_build_object(
    'actions', (select coalesce(pg_catalog.jsonb_agg(value), '[]'::jsonb) from jsonb_array_elements(v_actions) with ordinality as t(value, n) where n <= 3),
    'score', null,
    'score_label', 'Insufficient data'
  );
end
$$;
revoke all on function public.finance_home_briefing() from public, anon;
grant execute on function public.finance_home_briefing() to authenticated;

create or replace function public.finance_backtest_counts()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_owner uuid;
  v_out jsonb := '[]'::jsonb;
  v_week date;
begin
  select owner_id into v_owner from public.finance_transactions where source = 'monarch_mcp' limit 1;
  if v_owner is null then
    return pg_catalog.jsonb_build_object('weeks', '[]'::jsonb, 'txn_rows', 0);
  end if;
  for v_week in select generate_series(date '2026-11-02', date '2026-11-30', interval '7 days')::date
  loop
    v_out := v_out || pg_catalog.jsonb_build_array(pg_catalog.jsonb_build_object(
      'week', v_week,
      'txn_rows', (select count(*) from public.finance_transactions where owner_id = v_owner and posted_on between v_week and v_week + 6),
      'gambling_deposit_rows', (select count(*) from public.finance_transactions where owner_id = v_owner and category = 'Gambling Deposits' and amount < 0 and posted_on between v_week and v_week + 6),
      'restaurant_rows', (select count(*) from public.finance_transactions where owner_id = v_owner and category = 'Restaurants & Bars' and amount < 0 and pending = false and posted_on between v_week and v_week + 6),
      'discretionary_rows', (select count(*) from public.finance_transactions where owner_id = v_owner and public.finance_discretionary(category, amount, pending) and posted_on between v_week and v_week + 6),
      'paycheck_rows', (select count(*) from public.finance_transactions where owner_id = v_owner and category = 'Paychecks' and posted_on between v_week and v_week + 6),
      'fee_rows', (select count(*) from public.finance_transactions where owner_id = v_owner and category = 'Financial Fees' and amount < 0 and posted_on between v_week and v_week + 6),
      'over_phase1_cap', (select coalesce(sum(-amount) filter (where category = 'Gambling Deposits' and amount < 0), 0) > 100 from public.finance_transactions where owner_id = v_owner and posted_on between v_week and v_week + 6),
      'monday_deposit', exists (select 1 from public.finance_transactions where owner_id = v_owner and category = 'Gambling Deposits' and amount < 0 and posted_on between v_week and v_week + 6 and extract(isodow from posted_on) = 1),
      'restaurants_over_3', (select count(*) > 3 from public.finance_transactions where owner_id = v_owner and category = 'Restaurants & Bars' and amount < 0 and pending = false and posted_on between v_week and v_week + 6),
      'big_purchase', exists (select 1 from public.finance_transactions where owner_id = v_owner and public.finance_discretionary(category, amount, pending) and -amount > 250 and posted_on between v_week and v_week + 6),
      'empty_days', (
        select count(*) from generate_series(v_week, v_week + 6, interval '1 day') d(day)
        where not exists (
          select 1 from public.finance_transactions t
          where t.owner_id = v_owner and t.posted_on = d.day::date
        )
      )
    ));
  end loop;
  return pg_catalog.jsonb_build_object(
    'txn_rows', (select count(*) from public.finance_transactions where owner_id = v_owner and source = 'monarch_mcp'),
    'verified_cards', (select count(*) from public.finance_card_accounts where owner_id = v_owner and verified),
    'weeks', v_out
  );
end
$$;
revoke all on function public.finance_backtest_counts() from public, anon, authenticated;

notify pgrst, 'reload schema';
