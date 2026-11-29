-- Reverse 202611280100_specialist_loop.sql. TEST only.
-- Drops the specialist tables (their rows are generated and owner-scoped). It does not delete
-- quests, quest_instances, xp_ledger, companion rows or streaks. Quests created by the payday rule stay.
-- Corrections are dropped with their table; run only when no real corrections exist.

create or replace function public.get_lifetime_xp()
returns bigint language sql stable set search_path = ''
as $$
  select (
    coalesce((select sum(amount) from public.xp_ledger where owner_id = (select auth.uid())), 0)
    + coalesce((select sum(amount) from public.xp_ledger_adjustments where owner_id = (select auth.uid())), 0)
    + coalesce((select sum(xp_awarded) from public.health_lights_out where owner_id = (select auth.uid())), 0)
  )::bigint
$$;
revoke all on function public.get_lifetime_xp() from public, anon;
grant execute on function public.get_lifetime_xp() to authenticated;

create or replace function public.complete_payday_check(p_payday date, p_decision text, p_request_id uuid)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare
  v_owner uuid := auth.uid();
  v_today date;
  v_existing public.finance_payday_checks%rowtype;
  v_quest uuid;
  v_instance uuid;
  v_award jsonb;
  v_xp integer := 0;
begin
  if v_owner is null then raise exception 'Sign-in required'; end if;
  if p_request_id is null or p_decision is null
     or p_decision not in ('minimum_only', 'review_needed', 'extra_payment') then
    raise exception 'Invalid payday check';
  end if;
  if not public.finance_payday_allowed(p_payday) then raise exception 'Select a scheduled payday'; end if;
  v_today := public.quest_today();
  if p_payday > v_today then raise exception 'This payday check is not open yet'; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('payday:' || v_owner::text || ':' || p_payday::text, 0));
  select * into v_existing from public.finance_payday_checks
    where owner_id = v_owner and (payday = p_payday or request_id = p_request_id)
    limit 1;
  if found then
    return jsonb_build_object('already', true, 'xp_awarded', 0, 'payday', v_existing.payday, 'decision', v_existing.decision);
  end if;
  insert into public.quests (owner_id, title, domain, cadence, scheduled_for, quest_type)
  values (v_owner, 'Complete my payday money check', 'finance', 'once', p_payday, 'scheduled')
  returning id into v_quest;
  insert into public.quest_instances (owner_id, quest_id, due_date)
  values (v_owner, v_quest, p_payday)
  returning id into v_instance;
  v_award := public.set_quest_instance_status_v2(v_instance, 'complete');
  v_xp := coalesce((v_award->>'xp_awarded')::integer, 0);
  insert into public.finance_payday_checks (owner_id, payday, decision, request_id, quest_id, instance_id)
  values (v_owner, p_payday, p_decision, p_request_id, v_quest, v_instance);
  return jsonb_build_object(
    'already', false, 'xp_awarded', v_xp, 'payday', p_payday, 'decision', p_decision, 'quest_id', v_quest);
exception when unique_violation then
  select * into v_existing from public.finance_payday_checks
    where owner_id = v_owner and (payday = p_payday or request_id = p_request_id)
    limit 1;
  return jsonb_build_object('already', true, 'xp_awarded', 0, 'payday', coalesce(v_existing.payday, p_payday), 'decision', v_existing.decision);
end $$;

revoke all on function public.complete_payday_check(date, text, uuid) from public, anon;
grant execute on function public.complete_payday_check(date, text, uuid) to authenticated;

drop function if exists public.specialist_generate_payday();
drop function if exists public.specialist_memory_retract(uuid);
drop function if exists public.specialist_memory_save(text, text, text, text, text);
drop function if exists public.specialist_evaluate(text);
drop function if exists public.correct_assigned_completion(uuid, text, uuid);
drop function if exists public.complete_assigned_quest_from_claim(uuid, text, uuid);
drop function if exists public.complete_assigned_quest(uuid, text, text, uuid);
drop function if exists public.assigner_confirm_quest(uuid);
drop function if exists public.assign_companion_quest_with_purpose(text, text, date, text, text, text, integer);
drop function if exists public.set_specialist_authorization(text, boolean, integer);
drop function if exists public._st_make_room(uuid, text, integer, integer);
drop function if exists public._st_memory_system(uuid, text, text, text, text, text, text);
drop function if exists public._st_sweep(uuid);
drop function if exists public._st_authorized(uuid, text);
drop function if exists public._st_state(uuid, text);
drop function if exists public._st_habit_key(text);
drop table if exists public.specialist_evaluations;
drop table if exists public.quest_xp_corrections;
drop table if exists public.quest_completion_evidence;
drop table if exists public.specialist_memory;
drop table if exists public.quest_purpose;
drop table if exists public.specialist_habit_state;
drop table if exists public.specialist_authorizations;
drop function if exists public._st_block_update();
drop function if exists public._st_text_ok(text);
