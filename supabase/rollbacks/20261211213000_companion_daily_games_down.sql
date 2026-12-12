-- Rollback for 20261211213000_companion_daily_games. Removes only the companion_daily_plays term from lifetime_xp_total,
-- keeping any terms other migrations added, then drops the new objects.
do $patch$
declare
  v_def text := pg_catalog.pg_get_functiondef('public.lifetime_xp_total(uuid)'::regprocedure);
begin
  if pg_catalog.strpos(v_def, 'companion_daily_plays') > 0 then
    v_def := pg_catalog.regexp_replace(v_def, '\n\s*\+ coalesce\(\(select sum\(xp_awarded\) from public\.companion_daily_plays where owner_id = p_owner\), 0\)', '');
    execute v_def;
  end if;
end
$patch$;
revoke all on function public.lifetime_xp_total(uuid) from public, anon, authenticated;
drop function if exists public.companion_daily_play(text, jsonb);
drop function if exists public.companion_daily_status();
drop function if exists public._companion_daily_game_xp(text);
drop table if exists public.companion_daily_plays;
