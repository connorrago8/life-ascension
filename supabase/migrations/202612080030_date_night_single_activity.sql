-- TEST only. A date plan may have a single activity ("Coffee Saturday at 10").
-- The client parser already allows one step (3a00990); the RPC still required 2 to 5.
-- Additive: only the step-count floor changes, from 2 to 1. Ceiling, validation, and XP are unchanged.
-- Reverse with supabase/rollbacks/202612080030_date_night_single_activity_down.sql.
do $$
declare def text;
begin
  def := pg_get_functiondef('public.couple_create_date_night(text, text[], integer, integer, integer)'::regprocedure);
  if position('pg_catalog.cardinality(p_steps) < 2' in def) = 0 or position('pg_catalog.cardinality(v_steps) < 2' in def) = 0 then
    raise exception 'couple_create_date_night changed; review before relaxing the step floor';
  end if;
  def := replace(def, 'pg_catalog.cardinality(p_steps) < 2', 'pg_catalog.cardinality(p_steps) < 1');
  def := replace(def, 'pg_catalog.cardinality(v_steps) < 2', 'pg_catalog.cardinality(v_steps) < 1');
  execute def;
end $$;
