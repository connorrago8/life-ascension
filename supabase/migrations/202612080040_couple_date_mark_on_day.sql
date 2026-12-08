-- TEST only. Additive and reversible: replaces one function body. No data changes.
-- Server-side gate: Mark my part on a date night only works on the date's game day.
CREATE OR REPLACE FUNCTION public.couple_quest_mark(p_quest uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  u uuid := auth.uid(); b public.companion_bonds%rowtype; q public.couple_quests%rowtype;
  v_tz text; v_day date; v_period date; v_ready boolean; v_quest uuid; v_inst uuid; v_award jsonb;
  v_izzy integer := 0; v_ledger uuid; v_amount integer;
begin
  if u is null then raise exception 'Sign-in required'; end if;
  b := public._couple_active_bond();
  select * into q from public.couple_quests where id = p_quest and bond_id = b.id for update;
  if not found then raise exception 'Quest not found'; end if;
  v_tz := public.quest_timezone(b.inviter_id);
  v_day := public.quest_game_day(pg_catalog.now(), v_tz);
  v_period := public._couple_period(q.cadence, v_day);
  -- A date night is marked on its own game day (5 AM Chicago rules), never before, and only once agreed.
  if q.kind = 'date_night' then
    if q.plan_status is distinct from 'agreed' then raise exception 'This date is not agreed yet.'; end if;
    if q.due_at is not null and public.quest_game_day(q.due_at, v_tz) > v_day then
      raise exception 'You can mark this date on the day it happens.';
    end if;
  end if;
  insert into public.couple_quest_marks(quest_id, period_key, user_id) values (q.id, v_period, u)
  on conflict (quest_id, period_key, user_id) do nothing;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('couple-award:' || q.id::text || ':' || v_period::text, 0));
  v_ready := exists (select 1 from public.couple_quest_marks m where m.quest_id = q.id and m.period_key = v_period and m.user_id = b.inviter_id)
    and exists (select 1 from public.couple_quest_marks m where m.quest_id = q.id and m.period_key = v_period and m.user_id = b.companion_id);
  if not v_ready then
    return pg_catalog.jsonb_build_object('awarded', false, 'already', false, 'connorXp', 0, 'izzyXp', 0, 'period', v_period);
  end if;
  if exists (select 1 from public.couple_quest_awards a where a.quest_id = q.id and a.period_key = v_period) then
    return pg_catalog.jsonb_build_object('awarded', false, 'already', true, 'connorXp', 0, 'izzyXp', 0, 'period', v_period);
  end if;
  insert into public.quests(owner_id, title, domain, cadence, scheduled_for, quest_type)
  values (b.inviter_id, q.title, 'relationships', 'once', v_day, 'scheduled') returning id into v_quest;
  insert into public.quest_instances(owner_id, quest_id, due_date, status, completed_at)
  values (b.inviter_id, v_quest, v_day, 'completed', pg_catalog.now()) returning id into v_inst;
  v_award := public._award_personal_quest_xp(b.inviter_id, v_inst);
  if coalesce((v_award->>'awarded')::boolean, false) is not true then raise exception 'Quest XP award missing'; end if;
  v_amount := public.couple_companion_xp();
  if v_amount > 0 then
    insert into public.companion_xp_ledger(owner_id, bond_id, amount, source_key, reason)
    values (b.companion_id, b.id, v_amount, 'couple:' || q.id::text || ':' || v_period::text, 'couple_quest')
    on conflict (source_key) do nothing returning id into v_ledger;
    if v_ledger is not null then v_izzy := v_amount; end if;
  end if;
  insert into public.couple_quest_awards(quest_id, period_key, bond_id, personal_quest_id, instance_id, companion_ledger_id, companion_xp)
  values (q.id, v_period, b.id, v_quest, v_inst, v_ledger, v_izzy);
  insert into public.quest_events(owner_id, instance_id, event_type) values (b.inviter_id, v_inst, 'completed');
  return pg_catalog.jsonb_build_object('awarded', true, 'already', false, 'connorXp', coalesce((v_award->>'amount')::integer, 0), 'izzyXp', v_izzy, 'firstOfDay', v_award->'first_of_day', 'fire', v_award->'fire', 'period', v_period);
end $function$;
