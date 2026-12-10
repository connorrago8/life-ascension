-- Run against disposable TEST fixtures inside a transaction and roll back.
do $$
declare
  owner_id_fixture constant uuid := '00000000-0000-4000-8000-00000000b801';
  other_id constant uuid := '00000000-0000-4000-8000-00000000b802';
  request_id constant uuid := '00000000-0000-4000-8000-00000000b803';
  game_day date := public.quest_today();
  sleep_start timestamptz := (game_day + time '22:45') at time zone 'America/Chicago';
  sleep_end timestamptz := (game_day + 1 + time '06:30') at time zone 'America/Chicago';
  sleep_hash text;
  finance_hash text;
  payload jsonb := jsonb_build_array(jsonb_build_object(
    'id', 'connector-fixture', 'date', game_day, 'merchant', 'Synthetic Employer',
    'category', 'Paycheck', 'account_label', 'Checking', 'amount', 100, 'pending', false
  ));
  result jsonb;
begin
  insert into auth.users (id) values (owner_id_fixture), (other_id);
  perform set_config('request.jwt.claim.sub', owner_id_fixture::text, true);
  perform set_config('request.jwt.claim.role', 'authenticated', true);
  sleep_hash := encode(extensions.digest(convert_to(public.issue_health_ingest_token(false)->>'token', 'UTF8'), 'sha256'), 'hex');
  finance_hash := encode(extensions.digest(convert_to(public.finance_ingest_token_create()->>'token', 'UTF8'), 'sha256'), 'hex');
  insert into private.connector_modes (owner_id, connector)
    values (owner_id_fixture, 'sleep'), (owner_id_fixture, 'finance');
  result := public.ingest_apple_health(sleep_hash, request_id, sleep_start, sleep_end, 'apple_health', 'Oura');
  if result->>'error' is distinct from 'connector_disabled' then
    raise exception 'Disabled Sleep failed: %', result;
  end if;
  begin
    perform public.import_monarch_transactions(finance_hash, request_id, payload);
    raise exception 'Disabled Finance accepted records';
  exception when insufficient_privilege then
    if sqlerrm <> 'Finance connector is disabled' then raise; end if;
  end;
  if exists (select from public.health_sleep_ingest where owner_id = owner_id_fixture)
     or exists (select from public.finance_transactions where owner_id = owner_id_fixture) then
    raise exception 'Disabled connectors stored evidence';
  end if;

  update private.connector_modes set mode = 'shadow' where owner_id = owner_id_fixture;
  result := public.ingest_apple_health(sleep_hash, request_id, sleep_start, sleep_end, 'apple_health', 'Oura');
  if result->>'ok' is distinct from 'true' or result->>'xp_awarded' is distinct from '0' then
    raise exception 'Shadow Sleep failed: %', result;
  end if;
  result := public.import_monarch_transactions(finance_hash, request_id, payload);
  if result->>'inserted' is distinct from '1' then raise exception 'Shadow Finance failed: %', result; end if;
  result := public.import_monarch_transactions(finance_hash, request_id, payload);
  if result->>'replayed' is distinct from 'true' then raise exception 'Finance replay failed: %', result; end if;
  result := public._finance_verify_money(owner_id_fixture);
  if result #>> '{payment_posted,xp_awarded}' is distinct from '0'
     or result #>> '{no_spend_day,xp_awarded}' is distinct from '0' then
    raise exception 'Finance summary awarded Shadow XP: %', result;
  end if;
  result := private.finance_treasury_record_result(owner_id_fixture, 'quiet_days', game_day, game_day, 'matched', 15);
  if result->>'xp_awarded' is distinct from '0' then raise exception 'Treasury awarded Shadow XP'; end if;

  update private.connector_modes set mode = 'active', activated_at = now() where owner_id = owner_id_fixture;
  result := public.ingest_apple_health(sleep_hash, request_id, sleep_start, sleep_end, 'apple_health', 'Oura');
  if result->>'xp_awarded' is distinct from '0' then raise exception 'Sleep replay awarded historical XP'; end if;
  result := private.finance_treasury_record_result(owner_id_fixture, 'quiet_days', game_day, game_day, 'matched', 15);
  if result->>'xp_awarded' is distinct from '0' then raise exception 'Treasury awarded historical XP'; end if;
  if (select count(*) from public.health_sleep_ingest where owner_id = owner_id_fixture) <> 1
     or (select count(*) from public.finance_transactions where owner_id = owner_id_fixture) <> 1
     or exists (select from public.xp_ledger where owner_id = owner_id_fixture) then
    raise exception 'Unexpected evidence or progression totals';
  end if;

  perform set_config('request.jwt.claim.sub', other_id::text, true);
  if has_table_privilege('authenticated', 'private.connector_modes', 'UPDATE') then
    raise exception 'Client can change connector mode';
  end if;
  set local role authenticated;
  if exists (select from public.health_sleep_ingest where owner_id = owner_id_fixture)
     or exists (select from public.finance_transactions where owner_id = owner_id_fixture) then
    raise exception 'Second account accessed private connector state';
  end if;
  reset role;

  sleep_hash := encode(extensions.digest(convert_to(public.issue_health_ingest_token(false)->>'token', 'UTF8'), 'sha256'), 'hex');
  insert into private.connector_modes (owner_id, connector, mode, activated_at)
    values (other_id, 'sleep', 'active', now() - interval '3 days');
  result := public.ingest_apple_health(sleep_hash, request_id, sleep_start, sleep_end, 'apple_health', 'Oura');
  if result->>'xp_awarded' is distinct from '5' then raise exception 'Active Sleep failed: %', result; end if;
  result := public.ingest_apple_health(sleep_hash, request_id, sleep_start, sleep_end, 'apple_health', 'Oura');
  if result->>'xp_awarded' is distinct from '0' then raise exception 'Active Sleep paid twice'; end if;
end
$$;
