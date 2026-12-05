-- TEST-only history markers for project njqwwimzrsunheehnnnt.
-- Does not re-run SQL, rewrite functions, or touch player rows.
-- Production project ugcvhmrriazbbymjxvch is out of scope.
--
-- These repo files were already applied under timestamp versions:
--   202611280010_nutrition_diary.sql              as 20261129000230 nutrition_diary
--   202611280100_specialist_loop.sql              as 20261129000427 specialist_loop
--   202611280210_specialist_starter_memory.sql    as 20261129001430 specialist_starter_memory
--   202611280220_specialist_health_allowed.sql    as 20261129001438 specialist_health_allowed
--   202611280230_starter_quests_playable.sql      as 20261129004432 starter_quests_playable
-- Recording the repo versions stops a later push from executing the files again.
-- 202611280100 must stay recorded: re-running it would replace the playable
-- specialist functions that 20261129004432 already installed.

do $$
begin
  if to_regclass('public.nutrition_entries') is null
     or to_regclass('public.specialist_authorizations') is null
     or to_regprocedure('public.seed_specialist_memory(text)') is null
     or to_regprocedure('public._st_finance_generate(uuid, date)') is null then
    raise exception 'refusing history repair: consolidated objects are not all present';
  end if;
  if position('health' in pg_catalog.pg_get_functiondef('public.set_specialist_authorization(text, boolean, integer)'::regprocedure)) = 0 then
    raise exception 'refusing history repair: Health is not allowed on set_specialist_authorization';
  end if;
  if position('_st_finance_generate' in pg_catalog.pg_get_functiondef('public.specialist_generate_payday()'::regprocedure)) = 0 then
    raise exception 'refusing history repair: payday generator is not the playable wrapper';
  end if;

  if not exists (select 1 from supabase_migrations.schema_migrations where version = '202611280010') then
    insert into supabase_migrations.schema_migrations (version, name, statements)
    values ('202611280010', 'nutrition_diary',
      array['-- repo filename for the SQL applied as 20261129000230; not re-executed']);
  end if;
  if not exists (select 1 from supabase_migrations.schema_migrations where version = '202611280100') then
    insert into supabase_migrations.schema_migrations (version, name, statements)
    values ('202611280100', 'specialist_loop',
      array['-- repo filename for the SQL applied as 20261129000427; not re-executed']);
  end if;
  if not exists (select 1 from supabase_migrations.schema_migrations where version = '202611280210') then
    insert into supabase_migrations.schema_migrations (version, name, statements)
    values ('202611280210', 'specialist_starter_memory',
      array['-- repo filename for the SQL applied as 20261129001430; not re-executed']);
  end if;
  if not exists (select 1 from supabase_migrations.schema_migrations where version = '202611280220') then
    insert into supabase_migrations.schema_migrations (version, name, statements)
    values ('202611280220', 'specialist_health_allowed',
      array['-- repo filename for the SQL applied as 20261129001438; not re-executed']);
  end if;
  if not exists (select 1 from supabase_migrations.schema_migrations where version = '202611280230') then
    insert into supabase_migrations.schema_migrations (version, name, statements)
    values ('202611280230', 'starter_quests_playable',
      array['-- repo filename for the SQL applied as 20261129004432; not re-executed']);
  end if;
end $$;
