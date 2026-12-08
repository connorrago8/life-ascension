-- TEST only. Goals and date proposals. Step XP uses the existing couple award. Planning pays 0.
-- Reverse with supabase/rollbacks/202612060030_couple_goals_date_plans_down.sql.

create table public.couple_goals (
  id uuid primary key default gen_random_uuid(),
  bond_id uuid not null references public.companion_bonds(id) on delete cascade,
  template_key text,
  title text not null,
  title_key text not null,
  description text,
  reward_text text check (reward_text is null or char_length(reward_text) <= 200),
  target_date date,
  status text not null default 'active' check (status in ('active', 'completed', 'archived')),
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default pg_catalog.now(),
  completed_at timestamptz,
  unique (bond_id, title_key)
);
alter table public.couple_goals enable row level security;
create policy couple_goals_read on public.couple_goals for select to authenticated using (
  exists (
    select 1 from public.companion_bonds b
    where b.id = bond_id and b.status = 'active' and (select auth.uid()) in (b.inviter_id, b.companion_id)
  )
);
revoke all on public.couple_goals from public, anon, authenticated;
grant select on public.couple_goals to authenticated;

do $$
declare c name;
begin
  select conname into c from pg_catalog.pg_constraint
  where conrelid = 'public.couple_quests'::regclass and contype = 'c'
    and pg_catalog.pg_get_constraintdef(oid) like '%date_night%';
  if c is not null then
    execute format('alter table public.couple_quests drop constraint %I', c);
  end if;
end $$;
alter table public.couple_quests add constraint couple_quests_kind_check
  check (kind in ('shared', 'date_night', 'goal_step'));
alter table public.couple_quests
  add column goal_id uuid references public.couple_goals(id) on delete cascade,
  add column goal_position smallint,
  add column plan_status text not null default 'agreed' check (plan_status in ('proposed', 'agreed', 'declined')),
  add column proposed_by uuid;
create unique index couple_quests_goal_step on public.couple_quests (goal_id, goal_position);

create function public.couple_date_night_guard()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if new.kind = 'date_night' then
    new.plan_status := 'proposed';
    new.proposed_by := new.created_by;
  end if;
  return new;
end $$;
create trigger couple_date_night_guard
  before insert on public.couple_quests
  for each row execute function public.couple_date_night_guard();

create function public.couple_mark_gate()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare
  q public.couple_quests%rowtype;
  g public.couple_goals%rowtype;
  v_day date;
  v_tz text;
begin
  select * into q from public.couple_quests where id = new.quest_id;
  if exists (select 1 from public.couple_quest_awards a where a.quest_id = q.id) then
    return new;
  end if;
  if q.kind = 'date_night' and q.plan_status <> 'agreed' then
    raise exception 'Date not agreed yet';
  end if;
  if q.kind = 'goal_step' then
    select * into g from public.couple_goals where id = q.goal_id;
    if g.status <> 'active' then raise exception 'Finish the earlier step first'; end if;
    if q.goal_position > 1 and not exists (
      select 1 from public.couple_quests prev
      join public.couple_quest_awards a on a.quest_id = prev.id
      where prev.goal_id = q.goal_id and prev.goal_position = q.goal_position - 1
    ) then
      raise exception 'Finish the earlier step first';
    end if;
    select public.quest_timezone(b.inviter_id) into v_tz
    from public.companion_bonds b where b.id = q.bond_id;
    v_day := public.quest_game_day(pg_catalog.now(), v_tz);
    if exists (
      select 1 from public.couple_quests step
      join public.couple_quest_awards a on a.quest_id = step.id
      where step.goal_id = q.goal_id
        and public.quest_game_day(a.created_at, v_tz) = v_day
    ) then
      raise exception 'Next step opens tomorrow at 5 AM';
    end if;
  end if;
  return new;
end $$;
create trigger couple_mark_gate
  before insert on public.couple_quest_marks
  for each row execute function public.couple_mark_gate();

create function public.couple_goal_complete()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare v_goal uuid;
begin
  select goal_id into v_goal from public.couple_quests where id = new.quest_id;
  if v_goal is null then return new; end if;
  if not exists (
    select 1 from public.couple_quests step
    where step.goal_id = v_goal
      and not exists (select 1 from public.couple_quest_awards a where a.quest_id = step.id)
  ) then
    update public.couple_goals set status = 'completed', completed_at = pg_catalog.now()
    where id = v_goal and status = 'active';
  end if;
  return new;
end $$;
create trigger couple_goal_complete
  after insert on public.couple_quest_awards
  for each row execute function public.couple_goal_complete();

create function public.couple_goal_start(p_key text, p_title text, p_steps text[], p_reward text, p_target date)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare
  b public.companion_bonds%rowtype;
  v_title text;
  v_reward text;
  v_id uuid;
  v_step text;
  v_pos integer := 0;
begin
  b := public._couple_active_bond();
  if p_steps is null or pg_catalog.cardinality(p_steps) < 3 or pg_catalog.cardinality(p_steps) > 6 then
    raise exception 'Invalid goal';
  end if;
  if (select count(*) from public.couple_goals where bond_id = b.id and status = 'active') >= 3 then
    raise exception 'Too many goals';
  end if;
  v_title := public._couple_plain(p_title, 120);
  if v_title is null or char_length(v_title) < 1 then raise exception 'Invalid goal'; end if;
  v_reward := public._couple_plain(p_reward, 200);
  if p_target is not null and p_target < public.quest_game_day(pg_catalog.now(), public.quest_timezone(b.inviter_id)) then
    raise exception 'Invalid goal';
  end if;
  begin
    insert into public.couple_goals(bond_id, template_key, title, title_key, reward_text, target_date, created_by)
    values (b.id, nullif(p_key, ''), v_title, public.couple_title_key(v_title), v_reward, p_target, auth.uid())
    returning id into v_id;
  exception when unique_violation then
    raise exception 'Duplicate title';
  end;
  foreach v_step in array p_steps loop
    v_pos := v_pos + 1;
    v_step := public._couple_plain(v_step, 120);
    insert into public.couple_quests(bond_id, title, description, cadence, kind, title_key, goal_id, goal_position, created_by)
    values (
      b.id, v_step, 'Complete this shared step together.', 'once', 'goal_step',
      pg_catalog.left(public.couple_title_key(v_title), 90) || ':' || v_pos::text,
      v_id, v_pos, auth.uid()
    );
  end loop;
  return v_id;
end $$;
revoke all on function public.couple_goal_start(text, text, text[], text, date) from public, anon;
grant execute on function public.couple_goal_start(text, text, text[], text, date) to authenticated;

create function public.couple_goal_archive(p_goal uuid)
returns void language plpgsql security definer set search_path = ''
as $$
declare b public.companion_bonds%rowtype;
begin
  b := public._couple_active_bond();
  update public.couple_goals set status = 'archived'
  where id = p_goal and bond_id = b.id and status = 'active';
end $$;
revoke all on function public.couple_goal_archive(uuid) from public, anon;
grant execute on function public.couple_goal_archive(uuid) to authenticated;

create function public.couple_goals_board()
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
  return pg_catalog.jsonb_build_object('goals', coalesce((
    select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
      'id', g.id, 'templateKey', g.template_key, 'title', g.title, 'description', g.description,
      'rewardText', g.reward_text, 'targetDate', g.target_date, 'status', g.status,
      'completedAt', g.completed_at,
      'done', (select count(*) from public.couple_quests s join public.couple_quest_awards a on a.quest_id = s.id where s.goal_id = g.id),
      'total', (select count(*) from public.couple_quests s where s.goal_id = g.id),
      'steps', coalesce((
        select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
          'id', s.id, 'position', s.goal_position, 'title', s.title,
          'state', case
            when exists (select 1 from public.couple_quest_awards a where a.quest_id = s.id) then 'done'
            when s.goal_position = (
              select min(n.goal_position) from public.couple_quests n
              where n.goal_id = g.id and not exists (select 1 from public.couple_quest_awards a where a.quest_id = n.id)
            ) and not exists (
              select 1 from public.couple_quests step
              join public.couple_quest_awards a on a.quest_id = step.id
              where step.goal_id = g.id and public.quest_game_day(a.created_at, v_tz) = v_day
            ) then 'next'
            else 'locked'
          end,
          'lockReason', case
            when exists (select 1 from public.couple_quest_awards a where a.quest_id = s.id) then null
            when s.goal_position = (
              select min(n.goal_position) from public.couple_quests n
              where n.goal_id = g.id and not exists (select 1 from public.couple_quest_awards a where a.quest_id = n.id)
            ) and exists (
              select 1 from public.couple_quests step
              join public.couple_quest_awards a on a.quest_id = step.id
              where step.goal_id = g.id and public.quest_game_day(a.created_at, v_tz) = v_day
            ) then 'Next step opens tomorrow at 5 AM'
            when s.goal_position > 1 then 'Finish the earlier step first'
            else null
          end,
          'myDone', exists (select 1 from public.couple_quest_marks m where m.quest_id = s.id and m.user_id = u),
          'partnerDone', exists (select 1 from public.couple_quest_marks m where m.quest_id = s.id and m.user_id <> u)
        ) order by s.goal_position)
        from public.couple_quests s where s.goal_id = g.id
      ), '[]'::jsonb)
    ) order by g.created_at)
    from public.couple_goals g where g.bond_id = b.id
  ), '[]'::jsonb));
end $$;
revoke all on function public.couple_goals_board() from public, anon;
grant execute on function public.couple_goals_board() to authenticated;

create function public.couple_date_respond(p_quest uuid, p_accept boolean)
returns void language plpgsql security definer set search_path = ''
as $$
declare b public.companion_bonds%rowtype; q public.couple_quests%rowtype;
begin
  b := public._couple_active_bond();
  select * into q from public.couple_quests where id = p_quest and bond_id = b.id;
  if q.plan_status <> 'proposed' or q.proposed_by = auth.uid() then
    raise exception 'Date not agreed yet';
  end if;
  update public.couple_quests set plan_status = case when p_accept then 'agreed' else 'declined' end
  where id = p_quest;
end $$;
revoke all on function public.couple_date_respond(uuid, boolean) from public, anon;
grant execute on function public.couple_date_respond(uuid, boolean) to authenticated;

create function public.couple_date_reschedule(p_quest uuid, p_weekday integer, p_hour integer, p_minute integer)
returns void language plpgsql security definer set search_path = ''
as $$
declare
  b public.companion_bonds%rowtype;
  v_tz text;
  v_date date;
  v_due timestamptz;
begin
  b := public._couple_active_bond();
  if exists (select 1 from public.couple_quest_awards where quest_id = p_quest) then
    raise exception 'Date not agreed yet';
  end if;
  v_tz := public.quest_timezone(b.inviter_id);
  v_date := (pg_catalog.now() at time zone v_tz)::date;
  while pg_catalog.date_part('isodow', v_date)::integer <> p_weekday loop
    v_date := v_date + 1;
  end loop;
  v_due := (v_date::timestamp + pg_catalog.make_interval(hours => p_hour, mins => p_minute)) at time zone v_tz;
  if v_due <= pg_catalog.now() then
    v_due := ((v_date + 7)::timestamp + pg_catalog.make_interval(hours => p_hour, mins => p_minute)) at time zone v_tz;
  end if;
  update public.couple_quests
  set due_at = v_due, plan_status = 'proposed', proposed_by = auth.uid()
  where id = p_quest and bond_id = b.id;
end $$;
revoke all on function public.couple_date_reschedule(uuid, integer, integer, integer) from public, anon;
grant execute on function public.couple_date_reschedule(uuid, integer, integer, integer) to authenticated;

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
end $$;
revoke all on function public.couple_board() from public, anon;
grant execute on function public.couple_board() to authenticated;
