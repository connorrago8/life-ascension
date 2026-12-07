-- Reverse goals and date proposals. Restores the previous board and kind check.

drop trigger if exists couple_goal_complete on public.couple_quest_awards;
drop trigger if exists couple_mark_gate on public.couple_quest_marks;
drop trigger if exists couple_date_night_guard on public.couple_quests;
drop function if exists public.couple_goal_complete();
drop function if exists public.couple_mark_gate();
drop function if exists public.couple_date_night_guard();
drop function if exists public.couple_date_reschedule(uuid, integer, integer, integer);
drop function if exists public.couple_date_respond(uuid, boolean);
drop function if exists public.couple_goals_board();
drop function if exists public.couple_goal_archive(uuid);
drop function if exists public.couple_goal_start(text, text, text[], text, date);

create or replace function public.couple_board()
returns jsonb language plpgsql stable security definer set search_path = ''
as $$
declare
  u uuid := auth.uid();
  b public.companion_bonds%rowtype;
  v_tz text;
  v_day date;
begin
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
        'id', q.id, 'title', q.title, 'description', q.description, 'cadence', q.cadence, 'kind', q.kind, 'dueAt', q.due_at,
        'myDone', exists (select 1 from public.couple_quest_marks m where m.quest_id = q.id and m.user_id = u and m.period_key = public._couple_period(q.cadence, v_day)),
        'partnerDone', exists (select 1 from public.couple_quest_marks m where m.quest_id = q.id and m.user_id = case when b.inviter_id = u then b.companion_id else b.inviter_id end and m.period_key = public._couple_period(q.cadence, v_day)),
        'awarded', exists (select 1 from public.couple_quest_awards a where a.quest_id = q.id and a.period_key = public._couple_period(q.cadence, v_day)),
        'steps', coalesce((select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('id', st.id, 'position', st.position, 'title', st.title, 'done', st.done_at is not null) order by st.position) from public.couple_quest_steps st where st.quest_id = q.id), '[]'::jsonb)
      ) order by q.created_at)
      from public.couple_quests q where q.bond_id = b.id
    ), '[]'::jsonb));
end $$;

delete from public.couple_quests where kind = 'goal_step';
alter table public.couple_quests drop constraint if exists couple_quests_kind_check;
alter table public.couple_quests drop column if exists proposed_by;
alter table public.couple_quests drop column if exists plan_status;
alter table public.couple_quests drop column if exists goal_position;
alter table public.couple_quests drop column if exists goal_id;
drop table if exists public.couple_goals;
alter table public.couple_quests add constraint couple_quests_kind_check check (kind in ('shared', 'date_night'));
