-- Round 4: concurrent companion_state calls raced on the 'completed' notice insert (unique companion_notices_once,
-- HTTP 409) and could race the repeat-spawn insert. Notice insert is now idempotent; materialize is serialised per bond.
-- Additive, behaviour-preserving, reversible (see rollbacks/202612080075_companion_state_race_down.sql).

CREATE OR REPLACE FUNCTION public._companion_materialize(p_bond uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  b public.companion_bonds%rowtype;
  r public.companion_repeats%rowtype;
  v_today date;
  v_dow integer;
  v_quest uuid;
begin
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('companion-materialize:' || p_bond::text, 0));
  select * into b from public.companion_bonds where id = p_bond and status = 'active';
  if not found or b.companion_id is null then return; end if;
  v_today := public.quest_game_day(pg_catalog.now(), public.quest_timezone(b.inviter_id));
  v_dow := pg_catalog.date_part('isodow', v_today)::integer;
  for r in
    select * from public.companion_repeats
    where bond_id = b.id and active and deleted_at is null and weekday = v_dow
  loop
    if exists (select 1 from public.companion_repeat_spawns where repeat_id = r.id and game_day = v_today) then
      continue;
    end if;
    insert into public.companion_quests(bond_id, from_user, to_user, title, description, due_on, status, cadence)
      values (b.id, b.companion_id, b.inviter_id, r.title, r.description, v_today, 'sent', r.cadence)
      returning id into v_quest;
    perform public._place_companion_quest(v_quest);
    insert into public.companion_repeat_spawns(repeat_id, game_day, quest_id) values (r.id, v_today, v_quest);
  end loop;
end $function$;

CREATE OR REPLACE FUNCTION public.companion_state()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  u uuid := auth.uid();
  b public.companion_bonds%rowtype;
  partner uuid;
  v_tz text;
  v_today date;
  v_week date;
  v_done integer := 0;
  v_week_done integer := 0;
  v_dailies integer := 0;
  v_dailies_done integer := 0;
  v_xp integer := 0;
  v_streak integer := 0;
  v_cursor date;
begin
  if u is null then raise exception 'Sign-in required'; end if;
  update public.companion_quests q
    set status = 'completed', completed_at = coalesce(q.completed_at, i.completed_at)
    from public.quest_instances i
    where q.instance_id = i.id and i.status = 'completed' and q.status = 'accepted'
      and u in (q.from_user, q.to_user);
  select * into b from public.companion_bonds
    where u in (inviter_id, companion_id)
    order by (status = 'active') desc, (status = 'pending') desc, created_at desc
    limit 1;
  if not found then
    return jsonb_build_object('userId', u, 'bond', null, 'quests', '[]'::jsonb, 'activities', '[]'::jsonb,
      'notices', '[]'::jsonb, 'rewards', '[]'::jsonb, 'repeats', '[]'::jsonb, 'milestones', '[]'::jsonb);
  end if;
  if b.status = 'active' then
    perform public._companion_materialize(b.id);
    insert into public.companion_notices(bond_id, to_user, quest_id, kind)
    select q.bond_id, q.from_user, q.id, 'completed'
    from public.companion_quests q
    where q.bond_id = b.id and q.status = 'completed'
      and not exists (
        select 1 from public.companion_notices n where n.quest_id = q.id and n.kind = 'completed'
      )
    on conflict (quest_id, kind) do nothing;
  end if;
  partner := case when b.inviter_id = u then b.companion_id else b.inviter_id end;
  v_tz := public.quest_timezone(b.inviter_id);
  v_today := public.quest_game_day(pg_catalog.now(), v_tz);
  v_week := public.quest_week_start(v_today);
  select count(*) filter (where status = 'completed'),
         count(*) filter (where status = 'completed' and public.quest_week_start(coalesce(due_on, v_today)) = v_week),
         count(*) filter (where cadence = 'daily' and public.quest_week_start(coalesce(due_on, v_today)) = v_week),
         count(*) filter (where cadence = 'daily' and status = 'completed' and public.quest_week_start(coalesce(due_on, v_today)) = v_week)
    into v_done, v_week_done, v_dailies, v_dailies_done
    from public.companion_quests where bond_id = b.id;
  select coalesce(sum(l.amount), 0) into v_xp
    from public.xp_ledger l
    join public.companion_quests q on q.instance_id = l.instance_id
    where q.bond_id = b.id
      and public.quest_week_start(public.quest_game_day(l.awarded_at, v_tz)) = v_week;
  v_cursor := v_today;
  if not exists (
    select 1 from public.companion_quests q
    join public.quest_instances i on i.id = q.instance_id
    where q.bond_id = b.id and i.status = 'completed'
      and public.quest_game_day(i.completed_at, v_tz) = v_cursor
  ) then v_cursor := v_cursor - 1; end if;
  while v_streak < 366 and exists (
    select 1 from public.companion_quests q
    join public.quest_instances i on i.id = q.instance_id
    where q.bond_id = b.id and i.status = 'completed'
      and public.quest_game_day(i.completed_at, v_tz) = v_cursor
  ) loop
    v_streak := v_streak + 1;
    v_cursor := v_cursor - 1;
  end loop;
  return jsonb_build_object(
    'userId', u,
    'bond', jsonb_build_object(
      'id', b.id, 'status', b.status,
      'role', case when b.inviter_id = u then 'inviter' else 'companion' end,
      'expiresAt', b.expires_at, 'partnerId', partner,
      'partnerName', (select display_name from public.companion_identities where user_id = partner),
      'partnerTitle', (select title from public.companion_identities where user_id = partner),
      'partnerColor', (select quest_color from public.companion_identities where user_id = partner)
    ),
    'identity', (
      select jsonb_build_object('displayName', display_name, 'title', title, 'questColor', quest_color, 'avatarPath', avatar_path)
      from public.companion_identities where user_id = u
    ),
    'quests', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', q.id, 'title', q.title, 'description', q.description, 'dueOn', q.due_on,
        'status', q.status, 'cadence', q.cadence,
        'fromUser', q.from_user, 'toUser', q.to_user, 'instanceId', q.instance_id,
        'createdAt', q.created_at, 'completedAt', q.completed_at,
        'nudgedToday', exists (
          select 1 from public.companion_nudges n where n.quest_id = q.id and n.game_day = v_today
        )
      ) order by q.created_at desc)
      from public.companion_quests q where q.bond_id = b.id
    ), '[]'::jsonb),
    'activities', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', a.id, 'title', a.title, 'note', a.note, 'recordedBy', a.recorded_by,
        'subjectId', a.subject_id, 'xp', l.amount, 'voided', a.voided_at is not null, 'createdAt', a.created_at
      ) order by a.created_at desc)
      from public.companion_activities a
      left join public.xp_ledger l on l.id = a.ledger_id
      where a.bond_id = b.id
    ), '[]'::jsonb),
    'notices', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', n.id, 'kind', n.kind, 'questId', n.quest_id, 'title', q.title,
        'createdAt', n.created_at, 'readAt', n.read_at
      ) order by n.created_at desc)
      from public.companion_notices n
      left join public.companion_quests q on q.id = n.quest_id
      where n.to_user = u and n.bond_id = b.id
    ), '[]'::jsonb),
    'rewards', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', rw.id, 'text', rw.reward_text, 'goal', rw.goal_count,
        'progress', v_week_done, 'unlocked', v_week_done >= rw.goal_count
      ) order by rw.created_at desc)
      from public.companion_goal_rewards rw where rw.bond_id = b.id
    ), '[]'::jsonb),
    'repeats', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', rp.id, 'title', rp.title, 'cadence', rp.cadence, 'weekday', rp.weekday, 'active', rp.active
      ) order by rp.created_at desc)
      from public.companion_repeats rp where rp.bond_id = b.id and rp.deleted_at is null
    ), '[]'::jsonb),
    'recap', jsonb_build_object(
      'visible', pg_catalog.date_part('isodow', v_today) = 7,
      'done', v_week_done, 'streak', v_streak, 'xp', v_xp
    ),
    'milestones', jsonb_build_array(
      jsonb_build_object('key', 'quests-10', 'label', '10 quests together', 'earned', v_done >= 10),
      jsonb_build_object('key', 'quests-50', 'label', '50 quests together', 'earned', v_done >= 50),
      jsonb_build_object('key', 'quests-100', 'label', '100 quests together', 'earned', v_done >= 100),
      jsonb_build_object('key', 'perfect-week', 'label', 'Perfect week of her dailies', 'earned', v_dailies > 0 and v_dailies = v_dailies_done)
    ),
    'tipsSeen', coalesce((
      select jsonb_agg(tip_key) from public.companion_tips where user_id = u
    ), '[]'::jsonb)
  );
end $function$;
