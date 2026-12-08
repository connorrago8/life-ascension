-- Private, explicitly confirmed daily journal completions. The text is never sent.
-- Keep the normal completion RPC and XP engine; only an unrevealed flexible weekly
-- may be completed early through the journal. Fixed-day tasks retain their opening.
create or replace function public._set_quest_instance_status_v2(p_instance_id uuid, p_action text, p_journal_early_weekly boolean)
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
        if q.cadence='weekly' and (not p_journal_early_weekly or q.fixed_reveal is true) then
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

revoke all on function public._set_quest_instance_status_v2(uuid,text,boolean) from public, anon, authenticated, service_role;

create or replace function public.set_quest_instance_status_v2(p_instance_id uuid,p_action text)
returns jsonb language sql security definer set search_path = ''
as $$ select public._set_quest_instance_status_v2(p_instance_id,p_action,false) $$;
revoke all on function public.set_quest_instance_status_v2(uuid,text) from public,anon;
grant execute on function public.set_quest_instance_status_v2(uuid,text) to authenticated;

create or replace function public.journal_quest_options()
returns table (quest_id uuid,title text,due_date date,cadence text)
language sql stable security definer set search_path = ''
as $$
  with clock as (
    select auth.uid() as owner, public.quest_today() as day
  ), options as (
    select q.id, q.title, q.cadence,
      case when q.companion_one_shot and q.cadence='weekly' then public.quest_week_start(q.scheduled_for)
           when q.companion_one_shot then q.scheduled_for
           when q.cadence='weekly' then public.quest_week_start(c.day)
           when q.cadence='daily' then c.day
           else i.due_date end as due,
      q.companion_one_shot, q.scheduled_for, c.day, q.owner_id
    from public.quests q cross join clock c
    left join lateral (select x.due_date from public.quest_instances x where x.quest_id=q.id and x.owner_id=q.owner_id order by x.due_date desc limit 1) i on q.cadence='once'
    where q.owner_id=c.owner and q.active and q.target_amount is null
      and q.quest_type='scheduled'
      and q.domain <> 'finance'
      and lower(q.title) not in ('lights out','clean day','money move')
      and (q.scheduled_for is null or q.scheduled_for<=c.day or (q.cadence='weekly' and public.quest_week_start(q.scheduled_for)<=public.quest_week_start(c.day)))
      and (q.cadence<>'weekly' or q.fixed_reveal is not true or now()>=public.quest_weekly_appears_at(q.owner_id,q.id,public.quest_week_start(c.day),public.quest_timezone(q.owner_id)))
      and not exists(select 1 from public.quest_purpose p where p.quest_id=q.id and p.owner_id=q.owner_id and (p.specialist_id in ('health','finance') or not ('self_reported'=any(p.completion_methods))))
  )
  select o.id,o.title,o.due,o.cadence from options o
  where o.due is not null and o.due<=o.day
    and (case when o.companion_one_shot then o.day<=coalesce(o.scheduled_for,o.due)+7
      when o.cadence='once' then o.due>=o.day-2 else true end)
    and not exists(select 1 from public.quest_instances i where i.quest_id=o.id and i.owner_id=o.owner_id and i.due_date=o.due and i.status not in ('available','deferred'))
  order by o.title,o.id
$$;
revoke all on function public.journal_quest_options() from public,anon;
grant execute on function public.journal_quest_options() to authenticated;

create or replace function public.complete_journal_quest(p_quest_id uuid,p_due_date date)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare u uuid:=auth.uid(); q public.quests%rowtype; inst public.quest_instances%rowtype; v_id uuid; v_receipt jsonb;
begin
  if u is null then raise exception 'Authentication required'; end if;
  select * into q from public.quests where id=p_quest_id and owner_id=u;
  if not found then raise exception 'Quest not found'; end if;
  select * into inst from public.quest_instances where quest_id=q.id and owner_id=u and due_date=p_due_date;
  if inst.status='completed' then return public.set_quest_instance_status_v2(inst.id,'complete'); end if;
  if not exists(select 1 from public.journal_quest_options() o where o.quest_id=q.id and o.due_date=p_due_date) then
    raise exception 'Quest is not available for journal confirmation';
  end if;
  v_id:=inst.id;
  if v_id is null then
    if q.companion_one_shot or q.cadence='once' then raise exception 'Original instance missing'; end if;
    v_id:=public.ensure_quest_instance(q.id,public.quest_today());
  end if;
  if v_id is null then raise exception 'Quest is not open'; end if;
  if exists(select 1 from public.quest_purpose p where p.instance_id=v_id and p.owner_id=u) then
    return public.complete_assigned_quest(v_id,'self_reported','journal',gen_random_uuid());
  end if;
  v_receipt:=public._set_quest_instance_status_v2(v_id,'complete',true);
  return v_receipt;
end $$;
revoke all on function public.complete_journal_quest(uuid,date) from public,anon;
grant execute on function public.complete_journal_quest(uuid,date) to authenticated;
