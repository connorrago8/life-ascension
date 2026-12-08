-- Missed one-offs leave the open board. TEST project only: njqwwimzrsunheehnnnt.
-- Do not apply to production ugcvhmrriazbbymjxvch.
--
-- Forward only. Does not delete quests, instances, events, or XP.
-- Dismiss sets status 'dismissed'. Reschedule moves the due date and awards 0.
-- A one-off older than today and the previous 2 game days cannot be completed
-- until it is rescheduled. Daily and weekly windows are unchanged.
-- Reverse with supabase/rollbacks/202611290120_missed_one_offs_down.sql.

do $$
declare r record;
begin
  for r in
    select conname from pg_constraint
    where conrelid = 'public.quest_instances'::regclass and contype = 'c'
      and pg_get_constraintdef(oid) like '%available%'
      and pg_get_constraintdef(oid) like '%deferred%'
      and pg_get_constraintdef(oid) not like '%completed_at%'
  loop
    execute format('alter table public.quest_instances drop constraint %I', r.conname);
  end loop;
  for r in
    select conname from pg_constraint
    where conrelid = 'public.quest_events'::regclass and contype = 'c'
      and pg_get_constraintdef(oid) like '%deferred%'
  loop
    execute format('alter table public.quest_events drop constraint %I', r.conname);
  end loop;
end $$;

alter table public.quest_instances
  add constraint quest_instances_status_check
  check (status in ('available', 'completed', 'deferred', 'dismissed'));

alter table public.quest_events
  add constraint quest_events_event_type_check
  check (event_type in ('completed', 'deferred', 'resumed', 'dismissed'));

alter table public.companion_quests
  add column if not exists board_notice text;

alter table public.companion_quests
  drop constraint if exists companion_quests_board_notice_check;

alter table public.companion_quests
  add constraint companion_quests_board_notice_check
  check (board_notice is null or board_notice in ('missed', 'rescheduled'));

create or replace function public._quest_outside_window(p_cadence text, p_due date, p_today date)
returns boolean language sql immutable set search_path = ''
as $$ select p_cadence = 'once' and p_due < p_today - 2 $$;
revoke all on function public._quest_outside_window(text, date, date) from public, anon, authenticated;

create or replace function public.set_quest_instance_status(p_instance_id uuid, p_action text)
returns text language plpgsql security definer set search_path = ''
as $$
declare inst public.quest_instances%rowtype; q public.quests%rowtype; v_today date;
begin
 if auth.uid() is null then raise exception 'Authentication required'; end if;
 v_today := public.quest_game_day(pg_catalog.now(), public.quest_timezone(auth.uid()));
 if p_action not in ('complete','defer','resume') then raise exception 'Unsupported action'; end if;
 select * into inst from public.quest_instances where id=p_instance_id and owner_id=auth.uid() for update;
 if not found then raise exception 'Instance not found'; end if;
 select * into q from public.quests where id=inst.quest_id and owner_id=auth.uid();
 if not found then raise exception 'Quest not found'; end if;
 if inst.status='completed' then return 'completed'; end if;
 if inst.status='dismissed' then raise exception 'Dismissed quests stay in history'; end if;
 if not q.active then raise exception 'Active quest not found'; end if;
 if p_action='complete' then
   if q.target_amount is not null and inst.current_amount <> q.target_amount then
     raise exception 'Tracked quest has not reached its target';
   end if;
   if q.cadence='daily' and (inst.due_date > v_today or inst.due_date < q.scheduled_for) then
    raise exception 'Future daily quests cannot be completed';
   end if;
   if q.cadence='daily' and inst.due_date < v_today - 2 then
    raise exception 'Daily quests can only be completed for today or the previous 2 days';
   end if;
   if public._quest_outside_window(q.cadence, inst.due_date, v_today) then
    raise exception 'This quest is outside the completion window';
   end if;
   if q.cadence='once' and q.quest_type<>'goal' and inst.due_date>v_today then
    raise exception 'Future scheduled quest cannot be completed yet';
   end if;
   if q.cadence='weekly' then
    perform public._check_weekly_window(auth.uid(), q.id, inst.due_date);
   end if;
   update public.quest_instances set status='completed',completed_at=pg_catalog.now() where id=inst.id;
   perform public._award_quest_xp(auth.uid(), inst.id);
   if not exists (select 1 from public.xp_ledger where instance_id=inst.id and owner_id=auth.uid()) then
    raise exception 'Quest XP award missing';
   end if;
   insert into public.quest_events(owner_id,instance_id,event_type) values(auth.uid(),inst.id,'completed');
   return 'completed';
 elsif p_action='defer' and inst.status='available' then
   update public.quest_instances set status='deferred' where id=inst.id;
   insert into public.quest_events(owner_id,instance_id,event_type) values(auth.uid(),inst.id,'deferred');
   return 'deferred';
 elsif p_action='resume' and inst.status='deferred' then
   update public.quest_instances set status='available' where id=inst.id;
   insert into public.quest_events(owner_id,instance_id,event_type) values(auth.uid(),inst.id,'resumed');
   return 'available';
 end if;
 return inst.status;
end $$;
revoke all on function public.set_quest_instance_status(uuid, text) from public, anon;
grant execute on function public.set_quest_instance_status(uuid, text) to authenticated;

create or replace function public.set_quest_instance_status_v2(p_instance_id uuid, p_action text)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare
  inst public.quest_instances%rowtype;
  q public.quests%rowtype;
  v_today date;
  v_award jsonb;
  receipt_status text;
  receipt_xp integer := 0;
  receipt_awarded_at timestamptz;
  led public.xp_ledger%rowtype;
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  v_today := public.quest_game_day(pg_catalog.now(), public.quest_timezone(auth.uid()));
  if p_action is null or p_action not in ('complete','defer','resume') then raise exception 'Unsupported action'; end if;
  select * into inst from public.quest_instances where id=p_instance_id and owner_id=auth.uid() for update;
  if not found then raise exception 'Instance not found'; end if;
  select * into q from public.quests where id=inst.quest_id and owner_id=auth.uid();
  if not found then raise exception 'Quest not found'; end if;
  if inst.status <> 'completed' and not q.active then raise exception 'Active quest not found'; end if;
  if p_action='complete' then
    if inst.status <> 'completed' then
      if inst.status='dismissed' then raise exception 'Dismissed quests stay in history'; end if;
      if q.target_amount is not null and inst.current_amount is distinct from q.target_amount then
        raise exception 'Tracked quest has not reached its target';
      end if;
      if q.cadence='daily' and (inst.due_date > v_today or inst.due_date < q.scheduled_for) then
        raise exception 'Future daily quests cannot be completed';
      end if;
      if q.cadence='daily' and inst.due_date < v_today-2 then
        raise exception 'Daily quests can only be completed for today or the previous 2 days';
      end if;
      if public._quest_outside_window(q.cadence, inst.due_date, v_today) then
        raise exception 'This quest is outside the completion window';
      end if;
      if q.cadence='once' and q.quest_type<>'goal' and inst.due_date > v_today then
        raise exception 'Future scheduled quest cannot be completed yet';
      end if;
      if q.cadence='weekly' then
        perform public._check_weekly_window(auth.uid(), q.id, inst.due_date);
      end if;
    end if;
    if inst.status='completed' then
      receipt_status := 'already_awarded';
    else
      update public.quest_instances set status='completed', completed_at=pg_catalog.now() where id=inst.id;
      v_award := public._award_quest_xp(auth.uid(), inst.id);
      if (v_award->>'awarded')::boolean then
        receipt_status := 'awarded';
        receipt_xp := (v_award->>'amount')::integer;
      else
        receipt_status := 'already_awarded';
      end if;
      insert into public.quest_events(owner_id,instance_id,event_type) values(auth.uid(),inst.id,'completed');
    end if;
    select * into led from public.xp_ledger where instance_id=inst.id and owner_id=auth.uid();
    receipt_awarded_at := led.awarded_at;
    if receipt_awarded_at is null then receipt_status := 'not_awarded'; end if;
    return jsonb_build_object(
      'schema_version', 1,
      'status', 'completed',
      'quest_instance_id', inst.id,
      'quest_completion_confirmed', true,
      'reward_status', receipt_status,
      'xp_awarded', receipt_xp,
      'reward_confirmed', (receipt_awarded_at is not null),
      'reward_awarded_at', receipt_awarded_at,
      'base_xp', led.base_amount,
      'streak_fire', led.streak_fire,
      'first_of_day', led.first_of_day
    );
  elsif p_action='defer' and inst.status='available' then
    update public.quest_instances set status='deferred' where id=inst.id;
    insert into public.quest_events(owner_id,instance_id,event_type) values(auth.uid(),inst.id,'deferred');
    return jsonb_build_object('schema_version', 1, 'status', 'deferred', 'quest_instance_id', inst.id,
      'quest_completion_confirmed', false, 'reward_status', 'not_awarded', 'xp_awarded', 0,
      'reward_confirmed', false, 'reward_awarded_at', null);
  elsif p_action='resume' and inst.status='deferred' then
    update public.quest_instances set status='available' where id=inst.id;
    insert into public.quest_events(owner_id,instance_id,event_type) values(auth.uid(),inst.id,'resumed');
    return jsonb_build_object('schema_version', 1, 'status', 'available', 'quest_instance_id', inst.id,
      'quest_completion_confirmed', false, 'reward_status', 'not_awarded', 'xp_awarded', 0,
      'reward_confirmed', false, 'reward_awarded_at', null);
  end if;
  if inst.status='completed' then
    select awarded_at into receipt_awarded_at from public.xp_ledger where instance_id=inst.id and owner_id=auth.uid();
  end if;
  return jsonb_build_object('schema_version', 1, 'status', inst.status, 'quest_instance_id', inst.id,
    'quest_completion_confirmed', (inst.status='completed'),
    'reward_status', case when receipt_awarded_at is not null then 'already_awarded' else 'not_awarded' end,
    'xp_awarded', 0, 'reward_confirmed', (receipt_awarded_at is not null), 'reward_awarded_at', receipt_awarded_at);
end $$;
revoke all on function public.set_quest_instance_status_v2(uuid, text) from public, anon;
grant execute on function public.set_quest_instance_status_v2(uuid, text) to authenticated;

create or replace function public.dismiss_missed_quest(p_instance uuid)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare
  inst public.quest_instances%rowtype;
  q public.quests%rowtype;
  v_today date;
  v_xp int;
begin
  if auth.uid() is null then raise exception 'Sign-in required'; end if;
  v_today := public.quest_today();
  select * into inst from public.quest_instances where id = p_instance and owner_id = auth.uid() for update;
  if not found then raise exception 'Instance not found'; end if;
  select * into q from public.quests where id = inst.quest_id and owner_id = auth.uid();
  if not found or q.cadence <> 'once' then raise exception 'Only a one-off quest can be dismissed'; end if;
  if inst.status = 'completed' then raise exception 'Completed quests stay completed'; end if;
  if not public._quest_outside_window(q.cadence, inst.due_date, v_today) and inst.status <> 'dismissed' then
    raise exception 'This quest is still inside the completion window';
  end if;
  if inst.status <> 'dismissed' then
    update public.quest_instances set status = 'dismissed' where id = inst.id;
    insert into public.quest_events(owner_id, instance_id, event_type) values (auth.uid(), inst.id, 'dismissed');
    update public.companion_quests set board_notice = 'missed'
      where instance_id = inst.id and to_user = auth.uid();
  end if;
  select count(*) into v_xp from public.xp_ledger where instance_id = inst.id;
  return jsonb_build_object('ok', true, 'status', 'dismissed', 'deleted', false, 'xp_rows', v_xp, 'instance_id', inst.id);
end $$;
revoke all on function public.dismiss_missed_quest(uuid) from public, anon;
grant execute on function public.dismiss_missed_quest(uuid) to authenticated;

create or replace function public.reschedule_missed_quest(p_instance uuid, p_date date)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare
  inst public.quest_instances%rowtype;
  q public.quests%rowtype;
  v_today date;
begin
  if auth.uid() is null then raise exception 'Sign-in required'; end if;
  v_today := public.quest_today();
  if p_date is null then p_date := v_today; end if;
  if p_date < v_today or p_date > v_today + 366 then raise exception 'Choose today or a later date'; end if;
  select * into inst from public.quest_instances where id = p_instance and owner_id = auth.uid() for update;
  if not found then raise exception 'Instance not found'; end if;
  select * into q from public.quests where id = inst.quest_id and owner_id = auth.uid();
  if not found or q.cadence <> 'once' then raise exception 'Only a one-off quest can be rescheduled this way'; end if;
  if inst.status in ('completed', 'dismissed') then raise exception 'That quest is no longer open'; end if;
  if not public._quest_outside_window(q.cadence, inst.due_date, v_today) then
    raise exception 'This quest is still inside the completion window';
  end if;
  if exists (select 1 from public.quest_instances where quest_id = q.id and due_date = p_date and id <> inst.id) then
    raise exception 'An instance already exists on this date';
  end if;
  update public.quest_instances set due_date = p_date, status = 'available' where id = inst.id;
  update public.quests set scheduled_for = p_date where id = q.id;
  update public.companion_quests set board_notice = 'rescheduled', due_on = p_date
    where instance_id = inst.id and to_user = auth.uid();
  return jsonb_build_object('ok', true, 'due', p_date, 'xp_awarded', 0, 'instance_id', inst.id);
end $$;
revoke all on function public.reschedule_missed_quest(uuid, date) from public, anon;
grant execute on function public.reschedule_missed_quest(uuid, date) to authenticated;

notify pgrst, 'reload schema';
