-- Activity tiers are 5/10/20. The old log cannot write quest XP. Disposable database only.
\set ON_ERROR_STOP on

do $$
declare
  connor uuid := '00000000-0000-0000-0000-00000000f891';
  izzy uuid := '00000000-0000-0000-0000-00000000f892';
  r jsonb;
  before_rows integer;
  kept integer;
begin
  insert into auth.users(id) values (connor), (izzy);
  insert into public.companion_bonds(inviter_id, companion_id, status, token_hash, expires_at, accepted_at)
  values (connor, izzy, 'active', 'activity-f891', now() + interval '2 days', now());
  insert into public.companion_activities(bond_id, subject_id, recorded_by, request_id, title, dedupe_key, xp_awarded)
  select id, izzy, izzy, gen_random_uuid(), 'Kept history', 'kept-f891', 20
  from public.companion_bonds where token_hash = 'activity-f891';
  perform set_config('request.jwt.claim.sub', connor::text, true);
  execute 'set local role authenticated';
  r := public.companion_log_activity_v2(gen_random_uuid(), 'Small task', null, 'small', null);
  assert (r->>'xpAwarded')::int = 5, r::text;
  r := public.companion_log_activity_v2(gen_random_uuid(), 'Medium task', null, 'medium', null);
  assert (r->>'xpAwarded')::int = 10, r::text;
  r := public.companion_log_activity_v2(gen_random_uuid(), 'Big task', null, 'big', null);
  assert (r->>'xpAwarded')::int = 20, r::text;
  execute 'reset role';
  select count(*) into before_rows from public.xp_ledger;
  execute 'set local role authenticated';
  r := public.companion_log_activity(gen_random_uuid(), 'Wrapped task', null);
  assert (r->>'xpAwarded')::int = 5, r::text;
  execute 'reset role';
  assert (select count(*) from public.xp_ledger) = before_rows, 'v1 wrote quest XP';
  select xp_awarded into kept from public.companion_activities where title = 'Kept history';
  assert kept = 20, 'existing activity row changed';
end $$;

select 'activity xp smoke passed' as result;
