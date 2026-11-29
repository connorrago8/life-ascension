-- Health and Finance starting memory. Additive and reversible. TEST project only: njqwwimzrsunheehnnnt.
-- NOT YET APPLIED to TEST. Depends on 202611280100_specialist_loop.sql (Izzy track owns specialist_memory).
-- Do not apply outside the integration plan (no integration doc existed when this was written).
--
-- Inserts the playbook-derived starting notes for the Health and Finance specialists into the
-- owner's specialist_memory. Verified facts are separate from interpretations (epistemic_status).
-- Never overwrites a row that already exists, so anything Connor edited or retracted stays as is.
-- Text mirrors lib/specialists/seeds.ts (a unit test keeps them identical). No amounts, no names,
-- no dates with years, no notes; every body passes public._st_text_ok.
--
-- Reverse with supabase/rollbacks/202611280210_specialist_starter_memory_down.sql.

create or replace function public.seed_specialist_memory(p_specialist text)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare
  u uuid := auth.uid();
  v_added integer := 0;
begin
  if u is null then raise exception 'Sign-in required'; end if;
  if p_specialist not in ('health', 'finance') then raise exception 'No starting memory for this specialist'; end if;
  with seed(specialist_id, key, kind, epistemic_status, source_type, confidence, body) as (values
    ('health', 'bedtime_target', 'routine', 'verified', 'derived', 'high', 'Bedtime target is 11 PM. The game day rolls over at 5 AM Central.'),
    ('health', 'no_penalty_rule', 'context', 'verified', 'derived', 'high', 'Missed nights carry no penalty and never reduce earned XP.'),
    ('health', 'shift_variability', 'context', 'self_reported', 'manual', 'medium', 'Shifts vary, and a close can push bedtime later.'),
    ('health', 'low_friction', 'preference', 'self_reported', 'manual', 'medium', 'Keep it to one or two taps on a phone.'),
    ('health', 'nutrition_optional', 'preference', 'self_reported', 'manual', 'medium', 'Food logging is optional and earns 0 XP. It stays private to you.'),
    ('health', 'wind_down_cue', 'strategy', 'interpretation', 'derived', 'low', 'A short wind-down cue before 11 PM may help after a close. Not tested yet. This is a guess, not a fact.'),
    ('finance', 'payday_cadence', 'routine', 'verified', 'derived', 'high', 'Payday checks run every 14 days through spring, once pay has posted.'),
    ('finance', 'equal_credit', 'preference', 'verified', 'derived', 'high', 'Minimum only, review needed and extra payment all earn the same quest credit.'),
    ('finance', 'private_figures', 'context', 'verified', 'derived', 'high', 'Figures and account details stay in your private finance store, never in the game.'),
    ('finance', 'no_money_movement', 'context', 'verified', 'derived', 'high', 'The game never moves money and never contacts a lender.'),
    ('finance', 'followups_optional', 'preference', 'verified', 'derived', 'high', 'Follow-up quests are optional suggestions you accept first. Skipping costs nothing.'),
    ('finance', 'prep_ahead', 'strategy', 'interpretation', 'derived', 'low', 'Looking over what is due the day before may cut down review-needed results. Not tested yet. A guess.')
  ), ins as (
    insert into public.specialist_memory (owner_id, specialist_id, key, kind, epistemic_status, source_type, confidence, body)
    select u, s.specialist_id, s.key, s.kind, s.epistemic_status, s.source_type, s.confidence, s.body
      from seed s
     where s.specialist_id = p_specialist and public._st_text_ok(s.body)
    on conflict (owner_id, specialist_id, key) do nothing
    returning 1
  )
  select count(*) into v_added from ins;
  return jsonb_build_object('ok', true, 'specialist', p_specialist, 'added', v_added);
end $$;
revoke all on function public.seed_specialist_memory(text) from public, anon;
grant execute on function public.seed_specialist_memory(text) to authenticated;
