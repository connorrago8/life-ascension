do $$ begin
  assert pg_get_functiondef('public.lifetime_xp_total(uuid)'::regprocedure) like '%xp_ledger%';
  assert pg_get_functiondef('public.get_lifetime_xp()'::regprocedure) like '%lifetime_xp_total%';
  assert pg_get_functiondef('public._companion_lifetime_xp(uuid)'::regprocedure) like '%lifetime_xp_total%';
  assert pg_get_functiondef('public.crypt_level_for_owner(uuid)'::regprocedure) like '%lifetime_xp_total%';
end $$;
select 'shared lifetime xp smoke passed' as result;
