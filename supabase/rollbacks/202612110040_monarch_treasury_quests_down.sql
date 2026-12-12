-- Reverse 202612110040_monarch_treasury_quests.sql.
-- Keeps imported transactions, coverage rows, Treasury results and XP already earned.
drop function if exists public.ingest_monarch_sync(uuid, jsonb, date, date, text[], jsonb, jsonb);
drop function if exists public.record_monarch_sync_error(text);
drop function if exists public.monarch_disconnect();
drop function if exists public.monarch_connection();
drop function if exists public.monarch_save_connection(text, boolean);
drop function if exists public.finance_subscription_review(text, text);
drop function if exists public.finance_money_quests_evaluate();
drop function if exists public.finance_detected_subscriptions();
drop function if exists private.money_covered(uuid, date, date);
drop function if exists private.money_num(jsonb, text, numeric);
drop function if exists private.money_quest_seed(uuid);
update public.finance_monarch_sync_status set last_error = null where last_error in ('connector_disabled', 'not_configured');
alter table public.finance_monarch_sync_status drop constraint if exists finance_monarch_sync_status_last_error_check;
alter table public.finance_monarch_sync_status add constraint finance_monarch_sync_status_last_error_check
  check (last_error in ('sign_in_required', 'source_failed', 'import_failed'));
drop table if exists public.finance_subscription_reviews;
drop table if exists public.finance_synced_bills;
drop table if exists private.monarch_connections;
-- Restore the Oura-era overview (Monarch row status only).
create or replace function public.connector_sync_overview() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_owner uuid := auth.uid();
  v_out jsonb := '[]'::jsonb;
  v_conn boolean;
  v_mode text;
  v_s public.connector_sync_status%rowtype;
  v_tok timestamptz;
  v_has_tok boolean;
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
    select * into v_m from public.finance_monarch_sync_status where owner_id = v_owner;
    v_out := v_out || pg_catalog.jsonb_build_array(pg_catalog.jsonb_build_object(
      'connector', 'monarch', 'label', 'Monarch', 'connected', v_has_tok or v_m.owner_id is not null, 'can_sync', false,
      'status', case when not (v_has_tok or v_m.owner_id is not null) then 'not_connected'
        when v_m.last_error is not null then 'error' when v_m.last_success_at is not null then 'ok' else 'pending' end,
      'last_synced_at', v_m.last_success_at, 'last_attempt_at', v_m.last_attempt_at, 'error', v_m.last_error,
      'rewards', null));
  end if;
  return v_out;
end $$;
revoke all on function public.connector_sync_overview() from public, anon;
grant execute on function public.connector_sync_overview() to authenticated;
-- Optional: delete from public.treasury_quest_defs where quest_key in ('quiet_days','payment_guardian','subscription_hunter');
notify pgrst, 'reload schema';
