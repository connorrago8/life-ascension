-- Disable the Monarch sync fixture before applying this rollback.
-- This removes sync status history. Finance transactions and import tokens remain intact.
begin;

drop function if exists public.record_finance_monarch_sync(text, timestamptz, text, integer, integer, jsonb);
drop table if exists public.finance_monarch_sync_status;
revoke execute on function public.finance_caller_is_companion() from authenticated;

commit;
