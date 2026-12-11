-- TEST only. Additive and reversible: replaces one function body. No data changes.
-- couple_board and couple_weekly_recap return empty payloads for unconnected accounts (no 400s).
CREATE OR REPLACE FUNCTION public.couple_board()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  u uuid := auth.uid();
  b public.companion_bonds%rowtype;
  v_tz text;
  v_day date;
begin
  -- Unconnected accounts get an empty board instead of an error.
  if u is not null and not exists (
    select 1 from public.companion_bonds cb
    where cb.status = 'active' and u in (cb.inviter_id, cb.companion_id) and cb.companion_id is not null
  ) then
    return pg_catalog.jsonb_build_object('bonded', false, 'role', null, 'companionXp', 0, 'gameDay', null,
      'quests', '[]'::jsonb, 'dates', '[]'::jsonb);
  end if;
  b := public._couple_active_bond();
  u := auth.uid();
  v_tz := public.quest_timezone(b.inviter_id);
  v_day := public.quest_game_day(pg_catalog.now(), v_tz);
  return pg_catalog.jsonb_build_object(
    'role', case when b.inviter_id = u then 'adventurer' else 'companion' end,
    'companionXp', public.couple_companion_xp(),
    'gameDay', v_day,
    'quests', coalesce((
      select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
        'id', q.id, 'title', q.title, 'description', q.description, 'cadence', q.cadence,
        'kind', q.kind, 'dueAt', q.due_at,
        'goalId', q.goal_id, 'goalTitle', g.title,
        'myDone', exists (select 1 from public.couple_quest_marks m where m.quest_id = q.id and m.user_id = u and m.period_key = public._couple_period(q.cadence, v_day)),
        'partnerDone', exists (select 1 from public.couple_quest_marks m where m.quest_id = q.id and m.user_id = case when b.inviter_id = u then b.companion_id else b.inviter_id end and m.period_key = public._couple_period(q.cadence, v_day)),
        'awarded', exists (select 1 from public.couple_quest_awards a where a.quest_id = q.id and a.period_key = public._couple_period(q.cadence, v_day)),
        'steps', coalesce((select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('id', st.id, 'position', st.position, 'title', st.title, 'done', st.done_at is not null) order by st.position) from public.couple_quest_steps st where st.quest_id = q.id), '[]'::jsonb)
      ) order by q.created_at)
      from public.couple_quests q
      left join public.couple_goals g on g.id = q.goal_id
      where q.bond_id = b.id
        and (q.kind <> 'date_night' or q.plan_status = 'agreed')
        and (q.kind <> 'goal_step' or q.id = (
          select step.id from public.couple_quests step
          where step.goal_id = q.goal_id
            and not exists (select 1 from public.couple_quest_awards a where a.quest_id = step.id)
          order by step.goal_position limit 1
        ))
    ), '[]'::jsonb),
    'dates', coalesce((
      select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
        'id', q.id, 'title', q.title, 'dueAt', q.due_at, 'planStatus', q.plan_status,
        'proposedByMe', q.proposed_by = u,
        'steps', coalesce((select pg_catalog.jsonb_agg(st.title order by st.position) from public.couple_quest_steps st where st.quest_id = q.id), '[]'::jsonb)
      ))
      from public.couple_quests q
      where q.bond_id = b.id and q.kind = 'date_night' and q.plan_status in ('proposed', 'declined')
    ), '[]'::jsonb)
  );
end $function$;

CREATE OR REPLACE FUNCTION public.couple_weekly_recap()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  -- Unconnected accounts get a hidden, empty recap instead of an error.
  if auth.uid() is not null and not exists (
    select 1 from public.companion_bonds cb
    where cb.status = 'active' and auth.uid() in (cb.inviter_id, cb.companion_id) and cb.companion_id is not null
  ) then
    return pg_catalog.jsonb_build_object('visible', false, 'pending', false, 'bonded', false, 'schedule', null,
      'weekStart', null, 'weekEnd', null, 'timeZone', 'America/Chicago', 'partners', '[]'::jsonb);
  end if;
  return public._couple_weekly_recap_at(pg_catalog.now());
end $function$;
