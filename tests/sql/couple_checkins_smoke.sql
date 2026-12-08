-- Private check-ins. Disposable database only.
\set ON_ERROR_STOP on

do $$
declare
  connor uuid := '00000000-0000-0000-0000-00000000f861';
  izzy uuid := '00000000-0000-0000-0000-00000000f862';
  stranger uuid := '00000000-0000-0000-0000-00000000f863';
  entry uuid;
  hers uuid;
  before_c integer;
  before_i integer;
  before_a integer;
  before_h integer;
  board jsonb;
  hearts jsonb;
begin
  insert into auth.users(id) values (connor), (izzy), (stranger);
  insert into public.companion_bonds(inviter_id, companion_id, status, token_hash, expires_at, accepted_at)
  values (connor, izzy, 'active', 'checkin-f861', now() + interval '2 days', now());
  execute 'reset role';
  select count(*) into before_c from public.xp_ledger;
  select count(*) into before_i from public.companion_xp_ledger;
  select count(*) into before_a from public.companion_activities;
  select count(*) into before_h from public.relationship_heart_credits;
  perform set_config('request.jwt.claim.sub', connor::text, true);
  execute 'set local role authenticated';
  entry := public.couple_checkin_save('Quiet evening', 'A slow walk', false);
  perform set_config('request.jwt.claim.sub', izzy::text, true);
  assert (select count(*) from public.couple_checkins) = 0, 'partner cannot read a private entry';
  assert public.couple_checkins_shared() = '[]'::jsonb;
  board := public.couple_board();
  hearts := public.relationship_hearts();
  assert board::text !~ 'Quiet evening';
  assert hearts::text !~ 'Quiet evening';
  perform set_config('request.jwt.claim.sub', connor::text, true);
  perform public.couple_checkin_share(entry, true);
  perform set_config('request.jwt.claim.sub', izzy::text, true);
  assert public.couple_checkins_shared()::text ~ 'Quiet evening';
  assert (select count(*) from public.couple_checkins) = 0, 'sharing does not open the table';
  perform public.couple_checkin_delete(entry);
  perform set_config('request.jwt.claim.sub', connor::text, true);
  assert (select count(*) from public.couple_checkins where id = entry) = 1, 'partner cannot delete';
  perform public.couple_checkin_share(entry, false);
  perform set_config('request.jwt.claim.sub', izzy::text, true);
  assert public.couple_checkins_shared() = '[]'::jsonb, 'stop sharing hides it';
  hers := public.couple_checkin_save('Her own note', null, false);
  perform set_config('request.jwt.claim.sub', connor::text, true);
  assert public.couple_checkins_shared() = '[]'::jsonb;
  assert public.couple_checkins_mine()::text ~ 'Quiet evening';
  assert public.couple_checkins_mine()::text !~ 'Her own note';
  perform public.couple_checkin_delete(entry);
  assert (select count(*) from public.couple_checkins where id = entry) = 0;
  perform set_config('request.jwt.claim.sub', stranger::text, true);
  assert (select count(*) from public.couple_checkins) = 0;
  begin
    perform public.couple_checkin_save('Nope', null, false);
    raise exception 'stranger saved';
  exception when others then
    if sqlerrm <> 'Companion connection required' then raise; end if;
  end;
  perform set_config('request.jwt.claim.sub', '', true);
  begin
    perform public.couple_checkins_mine();
    raise exception 'signed out read';
  exception when others then
    if sqlerrm <> 'Sign-in required' then raise; end if;
  end;
  execute 'reset role';
  assert (select count(*) from public.xp_ledger) = before_c;
  assert (select count(*) from public.companion_xp_ledger) = before_i;
  assert (select count(*) from public.companion_activities) = before_a;
  assert (select count(*) from public.relationship_heart_credits) = before_h;
  assert (select id from public.couple_checkins where id = hers) = hers;
end $$;

\ir ../../supabase/rollbacks/202612060100_couple_checkins_down.sql
\ir ../../supabase/migrations/202612060100_couple_checkins.sql
\ir ../../supabase/rollbacks/202612060100_couple_checkins_down.sql

select 'couple checkins smoke passed' as result;
