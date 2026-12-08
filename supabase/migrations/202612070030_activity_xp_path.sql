-- TEST only. Connor's activity log uses the 5/10/20 path. v1 no longer pays quest XP.
-- Existing activity and ledger rows are not rewritten.
-- Reverse with supabase/rollbacks/202612070030_activity_xp_path_down.sql.

create or replace function public.companion_log_activity(p_request uuid, p_title text, p_note text)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare
  r jsonb;
  before_rows integer;
begin
  select count(*) into before_rows from public.xp_ledger;
  r := public.companion_log_activity_v2(p_request, p_title, p_note, null, null);
  if (select count(*) from public.xp_ledger) <> before_rows then
    raise exception 'Activity cannot pay quest XP';
  end if;
  return r;
end $$;
revoke all on function public.companion_log_activity(uuid, text, text) from public, anon;
grant execute on function public.companion_log_activity(uuid, text, text) to authenticated;
