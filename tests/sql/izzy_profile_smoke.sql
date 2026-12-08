-- Accept creates Izzy's profile. Backfill is idempotent. Disposable database only.
\set ON_ERROR_STOP on

do $$
declare
  connor uuid := '00000000-0000-0000-0000-00000000f911';
  izzy uuid := '00000000-0000-0000-0000-00000000f912';
  earlier uuid := '00000000-0000-0000-0000-00000000f913';
  host uuid := '00000000-0000-0000-0000-00000000f914';
  code text;
begin
  insert into auth.users(id) values (connor), (izzy), (earlier), (host);
  insert into public.companion_bonds(inviter_id, companion_id, status, token_hash, expires_at, accepted_at)
  values (connor, earlier, 'active', 'profile-earlier', now() + interval '2 days', now());
  perform public.companion_ensure_profile(earlier);
  assert (select timezone from public.profiles where id = earlier) = 'America/Chicago';
  update public.profiles set timezone = 'America/New_York' where id = earlier;
  perform public.companion_ensure_profile(earlier);
  assert (select timezone from public.profiles where id = earlier) = 'America/New_York', 'backfill overwrote a timezone';

  perform set_config('request.jwt.claim.sub', host::text, true);
  execute 'set local role authenticated';
  code := public.companion_invite()->>'code';
  perform set_config('request.jwt.claim.sub', izzy::text, true);
  perform public.companion_accept(code);
  execute 'reset role';
  assert (select timezone from public.profiles where id = izzy) = 'America/Chicago', 'accept did not create the profile';
  perform public.companion_ensure_profile(izzy);
  assert (select timezone from public.profiles where id = izzy) = 'America/Chicago';
end $$;

\ir ../../supabase/rollbacks/202612070050_izzy_profile_down.sql
\ir ../../supabase/migrations/202612070050_izzy_profile.sql
\ir ../../supabase/rollbacks/202612070050_izzy_profile_down.sql

select 'izzy profile smoke passed' as result;
