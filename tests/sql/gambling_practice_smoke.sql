-- Disposable PostgreSQL only. All fixtures are synthetic and rolled back.
\set ON_ERROR_STOP on
begin;
do $$
declare
  v_owner uuid := '00000000-0000-4000-8000-00000000a821';
  v_companion uuid := '00000000-0000-4000-8000-00000000a822';
  v_solo uuid := '00000000-0000-4000-8000-00000000a823';
  v_day date := (pg_catalog.now() at time zone 'America/Chicago')::date - 1;
  v_week date := public.quest_week_start(v_day);
  v_result jsonb;
  v_before bigint;
  v_award integer;
begin
  insert into auth.users(id) values (v_owner), (v_companion), (v_solo);
  insert into public.companion_bonds(inviter_id, companion_id, status, token_hash, expires_at, accepted_at)
  values (v_owner, v_companion, 'active', 'synthetic-practice', now() + interval '1 day', now());
  perform set_config('request.jwt.claim.sub', v_owner::text, true);
  execute 'set local role authenticated';
  v_result := public.finance_gambling_practice_check(true);
  assert v_result->>'status' = 'scheduled';
  assert public.finance_gambling_practice_check(true)->>'statement_day' = v_result->>'statement_day';
  execute 'reset role';
  delete from public.finance_gambling_practice where owner_id = v_owner;
  insert into public.finance_gambling_practice(owner_id, week_start, statement_day)
  values (v_owner, v_week, v_day);
  v_before := public.lifetime_xp_total(v_owner);
  assert public.finance_gambling_practice_check()->>'status' = 'data_missing';
  assert public.lifetime_xp_total(v_owner) = v_before;

  insert into public.finance_practice_coverage(owner_id, statement_day, verified_at)
  values (v_owner, v_day, v_day::timestamp at time zone 'America/Chicago');
  assert public.finance_gambling_practice_check()->>'status' = 'data_missing';
  update public.finance_practice_coverage set verified_at = now() where owner_id = v_owner;
  insert into public.finance_transactions(owner_id, source, external_id, posted_on, merchant, category, account_label, amount, row_hash, import_id, pending)
  values (v_owner, 'monarch_mcp', 'example-deposit', v_day, 'Synthetic Book', 'Sportsbook Deposit', 'Synthetic account', -12, repeat('a',64), gen_random_uuid(), true),
         (v_owner, 'monarch_mcp', 'example-withdrawal', v_day, 'Synthetic Book', 'Sportsbook Withdrawal', 'Synthetic account', 12, repeat('b',64), gen_random_uuid(), false);
  assert public.finance_gambling_practice_check()->>'status' = 'pending_verification';
  update public.finance_transactions set pending = false where external_id = 'example-deposit';
  assert public.finance_gambling_practice_check()->>'status' = 'activity_found';
  assert public.lifetime_xp_total(v_owner) = v_before;
  delete from public.finance_transactions where external_id = 'example-deposit';
  v_result := public.finance_gambling_practice_check();
  assert v_result->>'status' = 'complete';
  v_award := (v_result->>'xp_awarded')::integer;
  assert v_award > 0;
  assert (public.finance_gambling_practice_check()->>'xp_awarded')::integer = 0;
  assert public.lifetime_xp_total(v_owner) = v_before + v_award;
  -- A rollback removes practice state. The award receipt must still prevent a second payout.
  delete from public.finance_gambling_practice where owner_id = v_owner;
  insert into public.finance_gambling_practice(owner_id, week_start, statement_day)
  values (v_owner, v_week, v_day);
  v_result := public.finance_gambling_practice_check();
  assert v_result->>'status' = 'complete' and (v_result->>'xp_awarded')::integer = 0;
  assert public.lifetime_xp_total(v_owner) = v_before + v_award;

  execute 'set local role authenticated';
  perform set_config('request.jwt.claim.sub', v_solo::text, true);
  assert public.finance_gambling_practice_check()->>'status' = 'ready';
  perform set_config('request.jwt.claim.sub', v_companion::text, true);
  begin
    perform public.finance_gambling_practice_check();
    raise exception 'Companion could check private practice';
  exception when insufficient_privilege then null;
  end;
end $$;
rollback;
select 'gambling practice smoke passed';
