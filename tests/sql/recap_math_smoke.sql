-- Weekly recap totals match the lifetime sources for one fixture week.
\set ON_ERROR_STOP on

do $$
declare
  connor uuid := '00000000-0000-0000-0000-00000000f901';
  izzy uuid := '00000000-0000-0000-0000-00000000f902';
  bond uuid;
  recap jsonb;
  at timestamptz := '2026-11-10 18:00:00 America/Chicago';
begin
  insert into auth.users(id) values (connor), (izzy);
  insert into public.companion_bonds(inviter_id, companion_id, status, token_hash, expires_at, accepted_at)
  values (connor, izzy, 'active', 'recap-math-f901', now() + interval '2 days', now())
  returning id into bond;
  insert into public.quests(owner_id, title, domain, cadence, scheduled_for, quest_type) values
    (connor, 'Connor week', 'home', 'once', '2026-11-10', 'scheduled'),
    (izzy, 'Izzy week', 'home', 'once', '2026-11-10', 'scheduled');
  insert into public.quest_instances(owner_id, quest_id, due_date, status, completed_at)
  select owner_id, id, '2026-11-10', 'completed', at from public.quests where owner_id in (connor, izzy);
  insert into public.xp_ledger(owner_id, instance_id, amount, awarded_at)
  select owner_id, id, 10, at from public.quest_instances where owner_id in (connor, izzy);
  insert into public.health_lights_out(owner_id, game_day, request_id, prior_streak, xp_awarded)
  values (connor, '2026-11-10', gen_random_uuid(), 1, 5);
  insert into public.companion_xp_ledger(owner_id, bond_id, amount, source_key, reason, created_at)
  values (izzy, bond, 10, 'recap-math-f901', 'couple_quest', at);
  insert into public.companion_activities(bond_id, subject_id, recorded_by, request_id, title, dedupe_key, xp_awarded, created_at)
  values (bond, izzy, izzy, gen_random_uuid(), 'Logged week', 'recap-math-act', 10, at);

  perform set_config('request.jwt.claim.sub', connor::text, true);
  recap := public._couple_weekly_recap_at('2026-11-15 18:00:00 America/Chicago');
  assert (recap->'partners'->0->>'xp')::int = 15, recap::text;
  assert (recap->'partners'->1->>'xp')::int = 30, recap::text;
  assert recap::text !~* 'finance|health score|nutrition';
  perform set_config('request.jwt.claim.sub', izzy::text, true);
  recap := public._couple_weekly_recap_at('2026-11-15 18:00:00 America/Chicago');
  assert jsonb_array_length(recap->'partners') = 1;
  assert (recap->'partners'->0->>'xp')::int = 30, recap::text;
  assert recap::text !~ '"xp": 15';
  assert recap::text !~ 'adventurer';
end $$;

select 'recap math smoke passed' as result;
