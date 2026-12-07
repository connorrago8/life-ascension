-- Izzy's Sunday recap omits Connor's totals. Disposable database only.
\set ON_ERROR_STOP on

do $$
declare
  connor uuid := '00000000-0000-0000-0000-00000000f881';
  izzy uuid := '00000000-0000-0000-0000-00000000f882';
  recap jsonb;
begin
  insert into auth.users(id) values (connor), (izzy);
  insert into public.companion_bonds(inviter_id, companion_id, status, token_hash, expires_at, accepted_at)
  values (connor, izzy, 'active', 'recap-f881', now() + interval '2 days', now());
  insert into public.quests(owner_id, title, domain, cadence, scheduled_for, quest_type)
  values (connor, 'Privacy week', 'home', 'once', '2026-11-10', 'scheduled');
  insert into public.quest_instances(owner_id, quest_id, due_date, status, completed_at)
  select connor, id, '2026-11-10', 'completed', '2026-11-10 18:00:00 America/Chicago'
  from public.quests where owner_id = connor and title = 'Privacy week';
  insert into public.xp_ledger(owner_id, instance_id, amount, awarded_at)
  select connor, id, 40, '2026-11-10 18:00:00 America/Chicago'
  from public.quest_instances where owner_id = connor;
  perform set_config('request.jwt.claim.sub', izzy::text, true);
  recap := public._couple_weekly_recap_at('2026-11-15 18:00:00 America/Chicago');
  assert (recap->>'visible')::boolean, recap::text;
  assert jsonb_array_length(recap->'partners') = 1, recap::text;
  assert recap->'partners'->0->>'role' = 'companion';
  assert recap::text !~ 'adventurer';
  assert recap::text !~ connor::text;
  assert recap::text !~ '"xp": 40';
  perform set_config('request.jwt.claim.sub', connor::text, true);
  recap := public._couple_weekly_recap_at('2026-11-15 18:00:00 America/Chicago');
  assert recap->'partners'->0->>'role' = 'adventurer';
  assert (recap->'partners'->0->>'xp')::int = 40, recap::text;
end $$;

select 'recap privacy smoke passed' as result;
