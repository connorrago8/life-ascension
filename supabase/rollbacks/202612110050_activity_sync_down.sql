-- Reverse 202612110050_activity_sync.sql.
-- Restores lifetime_xp_total and the weekly couple recap to their previous bodies, then drops the
-- activity objects. Dropping activity_awards removes the activity XP it paid from lifetime XP.
-- Do not run once real activity awards exist unless that is intended. Lights Out, quest XP and
-- every other ledger are untouched.
CREATE OR REPLACE FUNCTION public.lifetime_xp_total(p_owner uuid)
 RETURNS bigint
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select (
    coalesce((select sum(amount) from public.xp_ledger where owner_id = p_owner), 0)
    + coalesce((select sum(amount) from public.xp_ledger_adjustments where owner_id = p_owner), 0)
    + coalesce((select sum(xp_awarded) from public.health_lights_out where owner_id = p_owner), 0)
    + coalesce((select sum(signed_delta) from public.quest_xp_corrections where owner_id = p_owner), 0)
    + coalesce((select sum(amount) from public.companion_xp_ledger where owner_id = p_owner), 0)
    + coalesce((
      select sum(xp_awarded) from public.companion_activities
      where subject_id = p_owner and voided_at is null and ledger_id is null
    ), 0)
  )::bigint
$function$;

CREATE OR REPLACE FUNCTION public._couple_weekly_recap_at(p_at timestamp with time zone)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  u uuid := auth.uid();
  b public.companion_bonds%rowtype;
  v_schedule text;
  v_tz text := 'America/Chicago';
  v_today date;
  v_week date;
  v_start timestamptz;
  v_end timestamptz;
  v_i integer;
  v_best integer := 0;
  v_len integer;
  v_connor_done integer := 0;
  v_connor_xp integer := 0;
  v_connor_life bigint := 0;
  v_izzy_done integer := 0;
  v_izzy_xp integer := 0;
  v_izzy_life bigint := 0;
  v_izzy_best integer := 0;
  v_couple integer := 0;
  v_moment text;
  v_highlight text;
  v_next text;
begin
  if u is null then raise exception 'Sign-in required'; end if;
  if p_at is null then raise exception 'Invalid recap'; end if;
  select * into b from public.companion_bonds
    where status = 'active' and u in (inviter_id, companion_id)
    order by accepted_at desc nulls last, created_at desc
    limit 1;
  if not found or b.companion_id is null then raise exception 'Companion connection required'; end if;
  select recap_schedule into v_schedule from public.couple_xp_config where singleton;
  if v_schedule is distinct from 'sunday_chicago_5am_previous_7' then
    return pg_catalog.jsonb_build_object(
      'visible', false, 'pending', true, 'schedule', v_schedule,
      'weekStart', null, 'weekEnd', null, 'timeZone', v_tz, 'partners', '[]'::jsonb);
  end if;
  v_today := public.quest_game_day(p_at, v_tz);
  if pg_catalog.date_part('isodow', v_today) <> 7 then
    return pg_catalog.jsonb_build_object(
      'visible', false, 'pending', true, 'schedule', v_schedule,
      'weekStart', null, 'weekEnd', null, 'timeZone', v_tz, 'partners', '[]'::jsonb);
  end if;
  v_week := v_today - 7;
  v_start := ((v_week::timestamp + interval '5 hours') at time zone v_tz);
  v_end := ((v_today::timestamp + interval '5 hours') at time zone v_tz);
  for v_i in 0..6 loop
    v_len := public._quest_streak_fire_at(b.inviter_id, v_week + v_i + 1, v_tz);
    if v_len > v_best then v_best := v_len; end if;
    v_len := public._companion_streak_at(b.companion_id, b.id, v_week + v_i + 1, v_tz);
    if v_len > v_izzy_best then v_izzy_best := v_len; end if;
  end loop;
  select count(*) filter (where net > 0), coalesce(sum(net) filter (where net > 0), 0)
    into v_connor_done, v_connor_xp
  from (
    select l.amount + coalesce((select sum(a.amount) from public.xp_ledger_adjustments a where a.ledger_id = l.id), 0) as net
    from public.xp_ledger l
    where l.owner_id = b.inviter_id and l.awarded_at >= v_start and l.awarded_at < v_end
  ) rows;
  v_connor_xp := v_connor_xp
    + coalesce((select sum(h.xp_awarded) from public.health_lights_out h where h.owner_id = b.inviter_id and h.game_day >= v_week and h.game_day < v_today), 0)
    + coalesce((select sum(c.signed_delta) from public.quest_xp_corrections c where c.owner_id = b.inviter_id and c.created_at >= v_start and c.created_at < v_end), 0)
    + coalesce((select sum(l.amount) from public.companion_xp_ledger l where l.owner_id = b.inviter_id and l.created_at >= v_start and l.created_at < v_end), 0)
    + coalesce((select sum(a.xp_awarded) from public.companion_activities a where a.subject_id = b.inviter_id and a.voided_at is null and a.ledger_id is null and a.created_at >= v_start and a.created_at < v_end), 0);
  v_connor_life := public.lifetime_xp_total(b.inviter_id);
  select count(*) into v_izzy_done from (
    select a.id from public.companion_activities a
      where a.bond_id = b.id and a.subject_id = b.companion_id and a.voided_at is null
        and a.created_at >= v_start and a.created_at < v_end
    union all
    select aw.id from public.couple_quest_awards aw
      where aw.bond_id = b.id and aw.created_at >= v_start and aw.created_at < v_end
  ) done_rows;
  select coalesce(sum(amount), 0)
    into v_izzy_xp
  from public.companion_xp_ledger l
  where l.owner_id = b.companion_id and l.bond_id = b.id and l.created_at >= v_start and l.created_at < v_end;
  v_izzy_xp := v_izzy_xp
    + coalesce((select sum(l.amount + coalesce((select sum(a.amount) from public.xp_ledger_adjustments a where a.ledger_id = l.id), 0))
        from public.xp_ledger l where l.owner_id = b.companion_id and l.awarded_at >= v_start and l.awarded_at < v_end), 0)
    + coalesce((select sum(a.xp_awarded) from public.companion_activities a where a.subject_id = b.companion_id and a.voided_at is null and a.ledger_id is null and a.created_at >= v_start and a.created_at < v_end), 0)
    + coalesce((select sum(h.xp_awarded) from public.health_lights_out h where h.owner_id = b.companion_id and h.game_day >= v_week and h.game_day < v_today), 0)
    + coalesce((select sum(c.signed_delta) from public.quest_xp_corrections c where c.owner_id = b.companion_id and c.created_at >= v_start and c.created_at < v_end), 0);
  v_izzy_life := public.lifetime_xp_total(b.companion_id);
  select count(*) into v_couple from public.couple_quest_awards aw
    where aw.bond_id = b.id and aw.created_at >= v_start and aw.created_at < v_end;
  select s.title into v_moment from (
    select a.title, a.created_at from public.companion_activities a
      where a.bond_id = b.id and a.voided_at is null and a.created_at >= v_start and a.created_at < v_end
    union all
    select q.title, aw.created_at from public.couple_quest_awards aw
      join public.couple_quests q on q.id = aw.quest_id
      where aw.bond_id = b.id and aw.created_at >= v_start and aw.created_at < v_end
  ) s order by s.created_at desc limit 1;
  select q.title into v_highlight from public.couple_quest_awards aw
    join public.couple_quests q on q.id = aw.quest_id
    where aw.bond_id = b.id and aw.created_at >= v_start and aw.created_at < v_end
    order by aw.created_at desc limit 1;
  select q.title into v_next from public.couple_quests q
    where q.bond_id = b.id
      and not exists (
        select 1 from public.couple_quest_awards aw
        where aw.quest_id = q.id and aw.created_at >= v_start and aw.created_at < v_end
      )
    order by q.created_at limit 1;
  return pg_catalog.jsonb_build_object(
    'visible', true,
    'pending', true,
    'schedule', v_schedule,
    'weekStart', v_week,
    'weekEnd', v_today,
    'timeZone', v_tz,
    'coupleQuestsCompleted', v_couple,
    'bestMomentTitle', v_moment,
    'coupleQuestTitle', v_highlight,
    'unlockNames', '[]'::jsonb,
    'nextQuestTitle', v_next,
    'partners', case
      when u = b.companion_id then pg_catalog.jsonb_build_array(
        pg_catalog.jsonb_build_object(
          'role', 'companion', 'userId', b.companion_id, 'done', v_izzy_done, 'xp', v_izzy_xp,
          'level', public.profile_level(v_izzy_life),
          'levelsGained', public.profile_level(v_izzy_life) - public.profile_level(v_izzy_life - v_izzy_xp),
          'longestStreak', v_izzy_best))
      else pg_catalog.jsonb_build_array(
        pg_catalog.jsonb_build_object(
          'role', 'adventurer', 'userId', b.inviter_id, 'done', v_connor_done, 'xp', v_connor_xp,
          'level', public.profile_level(v_connor_life),
          'levelsGained', public.profile_level(v_connor_life) - public.profile_level(v_connor_life - v_connor_xp),
          'longestStreak', v_best),
        pg_catalog.jsonb_build_object(
          'role', 'companion', 'userId', b.companion_id, 'done', v_izzy_done, 'xp', v_izzy_xp,
          'level', public.profile_level(v_izzy_life),
          'levelsGained', public.profile_level(v_izzy_life) - public.profile_level(v_izzy_life - v_izzy_xp),
          'longestStreak', v_izzy_best))
    end);
end $function$;

drop function if exists public.activity_overview();
drop function if exists public.ingest_activity_days(text, jsonb);
drop table if exists public.activity_awards;
drop table if exists public.activity_days;
drop table if exists private.activity_config;
notify pgrst, 'reload schema';
