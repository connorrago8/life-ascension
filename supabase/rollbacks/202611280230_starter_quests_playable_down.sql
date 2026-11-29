-- Reverse 202611280230_starter_quests_playable.sql.
-- Restores the specialist helpers from 202611280100_specialist_loop.sql.
-- Does not touch player rows. Not for production.

drop function if exists public._st_evaluate_health(uuid);
drop function if exists public._st_finance_generate(uuid, date);

alter table public.specialist_habit_state drop constraint if exists specialist_habit_state_habit_key_check;
alter table public.specialist_habit_state add constraint specialist_habit_state_habit_key_check
  check (habit_key in ('izzy_assigned', 'payday_check'));

create or replace function public._st_habit_key(p_specialist text)
returns text language sql immutable set search_path = ''
as $$ select case p_specialist when 'companionship' then 'izzy_assigned' when 'finance' then 'payday_check' else null end $$;
revoke all on function public._st_habit_key(text) from public, anon, authenticated;

create or replace function public.complete_assigned_quest(p_instance uuid, p_evidence text, p_method text, p_request_id uuid)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare
  u uuid := auth.uid();
  p public.quest_purpose%rowtype;
  v_key text;
  cq public.companion_quests%rowtype;
  v_receipt jsonb;
  v_rev public.quest_xp_corrections%rowtype;
  v_restored boolean := false;
begin
  if u is null then raise exception 'Sign-in required'; end if;
  if p_evidence is null or p_method is null or p_request_id is null
     or p_evidence not in ('verified', 'self_reported', 'assigner_confirmed', 'estimated', 'uncertain')
     or p_method not in ('journal', 'manual', 'assigner', 'sensor') then
    raise exception 'Invalid evidence';
  end if;
  select * into p from public.quest_purpose where instance_id = p_instance and owner_id = u for update;
  if not found then raise exception 'Quest not found'; end if;
  -- Only Verified and explicit Self-reported evidence can complete automatically.
  if p_evidence in ('estimated', 'uncertain') then
    return jsonb_build_object('ok', false, 'status', 'needs_confirmation', 'xp_awarded', 0);
  end if;
  if p_evidence = 'assigner_confirmed' and p.assigner_confirmed_at is null then
    return jsonb_build_object('ok', false, 'status', 'not_confirmed', 'xp_awarded', 0);
  end if;
  v_key := case when p_method = 'manual' then 'manual' else p_evidence end;
  if not (v_key = any (p.completion_methods)) then
    return jsonb_build_object('ok', false, 'status', 'method_not_allowed', 'xp_awarded', 0);
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('st-complete:' || p_instance::text, 0));
  if exists (select 1 from public.quest_completion_evidence
             where instance_id = p_instance and superseded_at is null)
     or exists (select 1 from public.quest_completion_evidence where owner_id = u and request_id = p_request_id) then
    return jsonb_build_object('ok', true, 'already', true, 'xp_awarded', 0);
  end if;
  select * into cq from public.companion_quests where instance_id = p_instance and to_user = u;
  if found then
    v_receipt := public.companion_complete_quest(cq.id);
  else
    v_receipt := public.set_quest_instance_status_v2(p_instance, 'complete');
  end if;
  insert into public.quest_completion_evidence (owner_id, instance_id, evidence_status, method, request_id)
    values (u, p_instance, p_evidence, p_method, p_request_id);
  update public.quest_purpose set state = 'completed' where instance_id = p_instance;
  -- A corrected occurrence can be completed legitimately once: restore the corrected amount.
  select * into v_rev from public.quest_xp_corrections
    where instance_id = p_instance and kind = 'reversal'
      and not exists (select 1 from public.quest_xp_corrections r
                      where r.instance_id = p_instance and r.kind = 'restoration' and r.created_at > quest_xp_corrections.created_at)
    order by created_at desc limit 1;
  if found and v_rev.signed_delta < 0 then
    insert into public.quest_xp_corrections (owner_id, instance_id, original_ledger_id, kind, signed_delta, reason_code, request_id, actor)
      values (u, p_instance, v_rev.original_ledger_id, 'restoration', -v_rev.signed_delta, 'recompleted',
              p_request_id, u);
    v_restored := true;
  end if;
  return coalesce(v_receipt, '{}'::jsonb) || jsonb_build_object('ok', true, 'evidence', p_evidence, 'restored', v_restored);
end $$;
revoke all on function public.complete_assigned_quest(uuid, text, text, uuid) from public, anon;
grant execute on function public.complete_assigned_quest(uuid, text, text, uuid) to authenticated;

create or replace function public.specialist_evaluate(p_specialist text default 'companionship')
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare
  u uuid := auth.uid();
  v_habit text := public._st_habit_key(p_specialist);
  st public.specialist_habit_state%rowtype;
  v_n integer; v_c integer; v_through timestamptz;
  v_outcome text; v_stage text; v_adapt text := 'none'; v_size text; v_remind text;
  v_stages text[] := array['awareness','foundation','building','consistency','independence','mastery','maintenance'];
  v_idx integer;
begin
  if u is null then raise exception 'Sign-in required'; end if;
  if v_habit is null then raise exception 'Unsupported specialist'; end if;
  perform public._st_sweep(u);
  st := public._st_state(u, p_specialist);
  select count(*), count(*) filter (where state = 'completed'), max(created_at)
    into v_n, v_c, v_through
    from (select state, created_at from public.quest_purpose
           where owner_id = u and specialist_id = p_specialist
             and (state = 'completed' or (state = 'retired' and retired_reason = 'expired_unfinished'))
           order by created_at desc limit 3) t;
  if v_n < 2 or v_through is null then
    return jsonb_build_object('ok', true, 'outcome', 'insufficient', 'stage', st.stage, 'resolved', v_n);
  end if;
  if exists (select 1 from public.specialist_evaluations
             where owner_id = u and specialist_id = p_specialist and habit_key = v_habit and evidence_through = v_through) then
    return jsonb_build_object('ok', true, 'already', true, 'stage', st.stage, 'outcome', 'unchanged');
  end if;
  v_idx := array_position(v_stages, st.stage);
  v_stage := st.stage; v_size := st.suggested_size; v_remind := st.reminder_level;
  if v_n >= 3 and v_c = v_n then
    v_outcome := 'advance'; v_idx := least(v_idx + 1, array_length(v_stages, 1)); v_stage := v_stages[v_idx];
    v_size := 'normal';
    v_remind := case when v_idx <= 3 then 'full' when v_idx <= 5 then 'light' else 'none' end;
    v_adapt := case when v_remind <> st.reminder_level then 'fewer_reminders' else 'none' end;
  elsif v_c * 2 < v_n then
    -- A genuine setback is not punished: the stage is kept and the next step gets smaller.
    v_outcome := 'simplify'; v_size := 'small'; v_adapt := 'smaller_next_step';
  else
    v_outcome := 'holding';
  end if;
  insert into public.specialist_evaluations
    (owner_id, specialist_id, habit_key, evidence_through, resolved_count, completed_count, outcome, stage_before, stage_after, adaptation_code)
    values (u, p_specialist, v_habit, v_through, v_n, v_c, v_outcome, st.stage, v_stage, v_adapt);
  update public.specialist_habit_state
     set stage = v_stage, suggested_size = v_size, reminder_level = v_remind,
         consecutive_completed = case when v_outcome = 'advance' then consecutive_completed + 1
                                      when v_outcome = 'simplify' then 0 else consecutive_completed end,
         last_evaluated_at = pg_catalog.now()
   where owner_id = u and specialist_id = p_specialist and habit_key = v_habit;
  perform public._st_memory_system(u, p_specialist, 'recent_follow_through', 'habit', 'verified', 'high',
    'Completed ' || v_c || ' of the last ' || v_n || ' assigned quests.');
  if v_outcome = 'simplify' then
    perform public._st_memory_system(u, p_specialist, 'size_hint', 'strategy', 'interpretation', 'low',
      'Smaller next steps may fit better right now. This is a guess, not a fact.');
  elsif v_outcome = 'advance' then
    perform public._st_memory_system(u, p_specialist, 'size_hint', 'strategy', 'interpretation', 'low',
      'Follow-through looks steady, so fewer reminders may be enough. This is a guess, not a fact.');
  end if;
  return jsonb_build_object('ok', true, 'outcome', v_outcome, 'stage', v_stage, 'adaptation', v_adapt,
    'resolved', v_n, 'completed', v_c, 'suggested_size', v_size, 'reminder_level', v_remind);
end $$;
revoke all on function public.specialist_evaluate(text) from public, anon;
grant execute on function public.specialist_evaluate(text) to authenticated;

create or replace function public.specialist_generate_payday()
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare
  u uuid := auth.uid();
  v_auth public.specialist_authorizations%rowtype;
  v_today date;
  v_state public.specialist_habit_state%rowtype;
  v_quest uuid; v_inst uuid; v_room text;
begin
  if u is null then raise exception 'Sign-in required'; end if;
  select * into v_auth from public._st_authorized(u, 'finance');
  if v_auth.owner_id is null then return jsonb_build_object('ok', false, 'reason', 'specialist_not_authorized'); end if;
  v_today := public.quest_today();
  if not public.finance_payday_allowed(v_today) then return jsonb_build_object('ok', true, 'created', false, 'reason', 'no_payday_today'); end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('st-payday:' || u::text || ':' || v_today::text, 0));
  if exists (select 1 from public.finance_payday_checks where owner_id = u and payday = v_today)
     or exists (select 1 from public.quest_purpose where owner_id = u and rule_id = 'finance.payday_check.v1' and game_day = v_today) then
    return jsonb_build_object('ok', true, 'created', false, 'reason', 'already_exists');
  end if;
  v_room := public._st_make_room(u, 'finance', 1, v_auth.max_active);
  if v_room <> 'ok' then return jsonb_build_object('ok', false, 'reason', v_room); end if;
  v_state := public._st_state(u, 'finance');
  insert into public.quests (owner_id, title, domain, cadence, scheduled_for, quest_type)
    values (u, 'Complete my payday money check', 'finance', 'once', v_today, 'scheduled') returning id into v_quest;
  insert into public.quest_instances (owner_id, quest_id, due_date) values (u, v_quest, v_today) returning id into v_inst;
  insert into public.quest_purpose (instance_id, owner_id, quest_id, specialist_id, habit_key, assigned_by_code,
      supports_code, why_code, stage, completion_methods, priority, rule_id, game_day)
    values (v_inst, u, v_quest, 'finance', 'payday_check', 'finance_director', 'payday_review', 'payday_today',
      v_state.stage, array['self_reported', 'manual'], 1, 'finance.payday_check.v1', v_today);
  return jsonb_build_object('ok', true, 'created', true, 'instance_id', v_inst, 'xp_awarded', 0);
end $$;
revoke all on function public.specialist_generate_payday() from public, anon;
grant execute on function public.specialist_generate_payday() to authenticated;
