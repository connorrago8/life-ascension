-- Disposable PostgreSQL only. All rows are synthetic and rolled back.
\set ON_ERROR_STOP on
begin;
do $$
declare
  owner uuid := '00000000-0000-4000-8000-00000000a711';
  companion uuid := '00000000-0000-4000-8000-00000000a712';
  solo uuid := '00000000-0000-4000-8000-00000000a713';
  day date;
  token_hash text;
  pending jsonb;
  posted jsonb;
  actor uuid;
  result jsonb;
begin
  insert into auth.users(id) values (owner), (companion), (solo);
  insert into public.companion_bonds(inviter_id, companion_id, status, token_hash, expires_at, accepted_at)
  values (owner, companion, 'active', 'synthetic-monarch-test', now() + interval '1 day', now());
  perform set_config('request.jwt.claim.sub', owner::text, true);
  day := public.quest_today();
  token_hash := encode(extensions.digest(convert_to(public.finance_ingest_token_create()->>'token', 'UTF8'), 'sha256'), 'hex');
  perform set_config('request.jwt.claim.sub', '', true);
  pending := jsonb_build_array(jsonb_build_object(
    'id', 'synthetic-1', 'date', day, 'merchant', 'Synthetic Shop', 'category', 'Groceries',
    'account_label', 'Synthetic Checking', 'amount', -12.34, 'pending', true));
  posted := jsonb_set(pending, '{0,pending}', 'false');

  execute 'set local role anon';
  result := public.import_monarch_transactions(token_hash, gen_random_uuid(), pending);
  assert (result->>'inserted')::integer = 1;
  result := public.import_monarch_transactions(token_hash, gen_random_uuid(), pending);
  assert (result->>'inserted')::integer = 0 and (result->>'unchanged')::integer = 1;
  result := public.import_monarch_transactions(token_hash, gen_random_uuid(), posted);
  assert (result->>'updated')::integer = 1;
  perform public.record_finance_monarch_sync(token_hash, now(), 'success', 0, 1, '{"debtChange":null}');
  perform public.record_finance_monarch_sync(token_hash, now(), 'sign_in_required', 0, 0, null);
  perform public.record_finance_monarch_sync(token_hash, now() - interval '1 minute', 'source_failed', 0, 0, null);
  execute 'reset role';

  perform set_config('request.jwt.claim.sub', owner::text, true);
  execute 'set local role authenticated';
  assert (select count(*) from public.finance_transactions) = 1;
  assert (select count(*) from public.finance_transactions t where not t.pending) = 1;
  assert (select last_success_at is not null and updated = 1 and last_error = 'sign_in_required'
    from public.finance_monarch_sync_status);
  foreach actor in array array[companion, solo] loop
    perform set_config('request.jwt.claim.sub', actor::text, true);
    assert (select count(*) from public.finance_transactions) = 0;
    assert (select count(*) from public.finance_monarch_sync_status) = 0;
  end loop;
end $$;
rollback;
select 'monarch sync smoke passed';
