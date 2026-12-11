-- Restores the 2-step floor on couple_create_date_night.
do $$
declare def text;
begin
  def := pg_get_functiondef('public.couple_create_date_night(text, text[], integer, integer, integer)'::regprocedure);
  def := replace(def, 'pg_catalog.cardinality(p_steps) < 1', 'pg_catalog.cardinality(p_steps) < 2');
  def := replace(def, 'pg_catalog.cardinality(v_steps) < 1', 'pg_catalog.cardinality(v_steps) < 2');
  execute def;
end $$;
