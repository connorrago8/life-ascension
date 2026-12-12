-- Rollback for 20261211230000_izzy_credit_and_photo_delete. Removes only the companion_credits term from lifetime_xp_total.
do $patch$
declare
  v_def text := pg_catalog.pg_get_functiondef('public.lifetime_xp_total(uuid)'::regprocedure);
begin
  if pg_catalog.strpos(v_def, 'companion_credits') > 0 then
    v_def := pg_catalog.regexp_replace(v_def, '\n\s*\+ coalesce\(\(select sum\(xp_awarded\) from public\.companion_credits where subject_id = p_owner and voided_at is null\), 0\)', '');
    execute v_def;
  end if;
end
$patch$;
revoke all on function public.lifetime_xp_total(uuid) from public, anon, authenticated;
drop function if exists public.companion_reward_photo_delete(uuid);
drop function if exists public.companion_credit_status();
drop function if exists public.companion_undo_credit(uuid);
drop function if exists public.companion_give_credit(uuid, text);
drop function if exists public._companion_credit_config();
drop table if exists public.companion_credits;
