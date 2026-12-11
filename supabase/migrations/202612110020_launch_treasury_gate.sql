-- Production launch helper: route the public Treasury result RPC through the
-- connector-mode gate in private.finance_treasury_record_result (same body TEST runs).
-- Additive; rollback = re-run the public function from 202612080080_treasury_quests.
CREATE OR REPLACE FUNCTION public.finance_treasury_record_result(p_owner uuid, p_key text, p_period_start date, p_period_end date, p_status text, p_xp integer)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if coalesce(
    nullif(pg_catalog.current_setting('request.jwt.claim.role', true), ''),
    nullif(pg_catalog.current_setting('request.jwt.claims', true), '')::jsonb->>'role'
  ) is distinct from 'service_role'
  then raise exception 'Service role required' using errcode = '42501'; end if;
  return private.finance_treasury_record_result(p_owner, p_key, p_period_start, p_period_end, p_status, p_xp);
end $function$
;
revoke all on function public.finance_treasury_record_result(uuid,text,date,date,text,integer) from public, anon, authenticated;
grant execute on function public.finance_treasury_record_result(uuid,text,date,date,text,integer) to service_role;
revoke all on function private.finance_treasury_record_result(uuid,text,date,date,text,integer) from public, anon, authenticated, service_role;
