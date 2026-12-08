-- Partner assignments: seven calendar game days after their scheduled date. No stored progress is changed.
create or replace function public.set_quest_instance_status(p_instance_id uuid, p_action text)
returns text language plpgsql security definer set search_path = ''
as $$
declare inst public.quest_instances%rowtype; q public.quests%rowtype; v_today date; v_partner_due date;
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
   select max(c.due_on) into v_partner_due from public.companion_quests c
    where c.instance_id=inst.id and c.to_user=auth.uid() and c.status='accepted';
   if q.companion_one_shot or v_partner_due is not null then
     -- A partner assignment is one occurrence, even when its grace spans periods.
     if inst.due_date <> (case when q.cadence='weekly' then public.quest_week_start(coalesce(v_partner_due,q.scheduled_for,inst.due_date)) else coalesce(v_partner_due,q.scheduled_for,inst.due_date) end)
        or inst.due_date > v_today then
       raise exception 'Partner quest is not open yet';
     end if;
     if v_today > coalesce(v_partner_due,q.scheduled_for,inst.due_date) + 7 then
       raise exception 'Partner quest grace period has ended';
     end if;
   else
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
  v_partner_due date;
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
      select max(c.due_on) into v_partner_due from public.companion_quests c
       where c.instance_id=inst.id and c.to_user=auth.uid() and c.status='accepted';
      if q.companion_one_shot or v_partner_due is not null then
        -- A partner assignment is one occurrence, even when its grace spans periods.
        if inst.due_date <> (case when q.cadence='weekly' then public.quest_week_start(coalesce(v_partner_due,q.scheduled_for,inst.due_date)) else coalesce(v_partner_due,q.scheduled_for,inst.due_date) end)
           or inst.due_date > v_today then
          raise exception 'Partner quest is not open yet';
        end if;
        if v_today > coalesce(v_partner_due,q.scheduled_for,inst.due_date) + 7 then
          raise exception 'Partner quest grace period has ended';
        end if;
      else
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
