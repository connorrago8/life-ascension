-- Reverses supabase/migrations/202612120010_journal_cards_plans.sql. Removes the XP term first.
do $patch$
declare v_def text := pg_catalog.pg_get_functiondef('public.lifetime_xp_total(uuid)'::regprocedure);
begin
  if pg_catalog.strpos(v_def, 'planned_activity_marks') > 0 then
    v_def := pg_catalog.regexp_replace(v_def, '\n\s*\+ coalesce\(\(select sum\(xp_awarded\) from public\.planned_activity_marks where user_id = p_owner\), 0\)', '');
    execute v_def;
  end if;
end
$patch$;
revoke all on function public.lifetime_xp_total(uuid) from public, anon, authenticated;
drop function if exists public.journal_card_apply(uuid, jsonb);
drop function if exists public.journal_cards_today();
drop function if exists public.plan_cancel(uuid);
drop function if exists public.plan_mark(uuid, text);
drop function if exists public.plans_upcoming();
drop function if exists public.plans_add(jsonb);
drop function if exists public._plans_insert(uuid, text, date, time, boolean, text);
drop function if exists public._plans_active_bond(uuid);
drop function if exists public._plans_config();
drop table if exists public.planned_activity_marks;
drop table if exists public.planned_activities;
drop table if exists public.journal_card_log;
