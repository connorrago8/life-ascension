-- Make Health and Finance starter quests playable. Additive and reversible.
-- TEST project only: njqwwimzrsunheehnnnt. Do not apply to production.
--
-- Finance: the specialist creates a real quest instance (with purpose) on a scheduled payday, or ONE
--   catch-up instance for the most recent missed payday (last 13 days). Idempotent per owner + rule +
--   payday (quest_purpose_rule_day unique index + advisory lock + exists check). Gated by
--   specialist_authorizations. complete_payday_check already adopts this instance, so it pays once.
--   complete_assigned_quest refuses payday instances (they need a decision code), so the journal/manual
--   path cannot pay a payday quest a second way.
-- Health: Lights Out stays on record_lights_out (no generated instance, no double pay). specialist_evaluate
--   now handles 'health' from recorded nights: stage never regresses; three empty nights -> smaller next step.
-- No amounts, no notes. Reverse with supabase/rollbacks/202611280230_starter_quests_playable_down.sql.

alter table public.specialist_habit_state drop constraint specialist_habit_state_habit_key_check;
alter table public.specialist_habit_state add constraint specialist_habit_state_habit_key_check
  check (habit_key in ('izzy_assigned', 'payday_check', 'lights_out'));

create or replace function public._st_habit_key(p_specialist text)
returns text language sql immutable set search_path = ''
as $$ select case p_specialist when 'companionship' then 'izzy_assigned' when 'finance' then 'payday_check' when 'health' then 'lights_out' else null end $$;
revoke all on function public._st_habit_key(text) from public, anon, authenticated;

create or replace function public._st_evaluate_health(p_owner uuid)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare
  st public.specialist_habit_state%rowtype;
  v_today date := public.quest_today();
  v_total integer; v_last7 integer; v_recent integer; v_through timestamptz;
  v_stages text[] := array['awareness','foundation','building','consistency','independence','mastery','maintenance'];
  v_idx integer; v_cand integer; v_stage text; v_size text; v_remind text; v_outcome text; v_adapt text := 'none';
begin
  st := public._st_state(p_owner, 'health');
  select count(*), count(*) filter (where game_day between v_today - 6 and v_today),
         count(*) filter (where game_day between v_today - 3 and v_today - 1),
         max(created_at)
    into v_total, v_last7, v_recent, v_through
    from public.health_lights_out where owner_id = p_owner;
  if v_total = 0 then
    return jsonb_build_object('ok', true, 'outcome', 'insufficient', 'stage', st.stage, 'resolved', 0);
  end if;
  v_cand := case when v_total < 7 then 2 when v_total >= 14 and v_last7 >= 6 then 4 else 3 end;
  v_idx := greatest(array_position(v_stages, st.stage), v_cand); -- a stage never regresses
  v_stage := v_stages[v_idx];
  v_size := case when v_recent = 0 and v_total > 0 and v_today - 3 >= (select min(game_day) from public.health_lights_out where owner_id = p_owner)
                 then 'small' else 'normal' end;
  v_remind := case when v_idx <= 4 then 'full' when v_idx = 5 then 'light' else 'none' end;
  v_outcome := case when v_size = 'small' then 'simplify' when v_idx > array_position(v_stages, st.stage) then 'advance' else 'holding' end;
  v_adapt := case when v_size = 'small' then 'smaller_next_step' when v_remind <> st.reminder_level and v_remind <> 'full' then 'fewer_reminders' else 'none' end;
  if exists (select 1 from public.specialist_evaluations
             where owner_id = p_owner and specialist_id = 'health' and habit_key = 'lights_out' and evidence_through = v_through) then
    return jsonb_build_object('ok', true, 'already', true, 'outcome', 'unchanged', 'stage', st.stage, 'suggested_size', st.suggested_size);
  end if;
  insert into public.specialist_evaluations
    (owner_id, specialist_id, habit_key, evidence_through, resolved_count, completed_count, outcome, stage_before, stage_after, adaptation_code)
    values (p_owner, 'health', 'lights_out', v_through, 7, v_last7, v_outcome, st.stage, v_stage, v_adapt);
  update public.specialist_habit_state
     set stage = v_stage, suggested_size = v_size, reminder_level = v_remind,
         consecutive_completed = v_last7, last_evaluated_at = pg_catalog.now()
   where owner_id = p_owner and specialist_id = 'health' and habit_key = 'lights_out';
  perform public._st_memory_system(p_owner, 'health', 'recent_follow_through', 'habit', 'verified', 'high',
    'Lights Out recorded on ' || v_last7 || ' of the last 7 nights.');
  if v_size = 'small' then
    perform public._st_memory_system(p_owner, 'health', 'size_hint', 'strategy', 'interpretation', 'low',
      'A smaller step, like setting a wind-down cue, may fit better right now. This is a guess, not a fact.');
  end if;
  return jsonb_build_object('ok', true, 'outcome', v_outcome, 'stage', v_stage, 'adaptation', v_adapt,
    'last7', v_last7, 'suggested_size', v_size, 'reminder_level', v_remind);
end $$;
revoke all on function public._st_evaluate_health(uuid) from public, anon, authenticated;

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
  -- Health evaluates from recorded Lights Out nights (record_lights_out stays the only pay path).
  if p_specialist = 'health' then return public._st_evaluate_health(u); end if;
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

-- Internal: generate today's payday quest or one catch-up. Not granted to clients; p_today comes from
-- public.quest_today() in the public wrapper (smokes may call it as postgres inside a rolled-back txn).
create or replace function public._st_finance_generate(p_owner uuid, p_today date)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare
  v_auth public.specialist_authorizations%rowtype;
  v_state public.specialist_habit_state%rowtype;
  v_day date; v_why text; v_catch boolean := false;
  v_quest uuid; v_inst uuid; v_room text;
begin
  select * into v_auth from public._st_authorized(p_owner, 'finance');
  if v_auth.owner_id is null then return jsonb_build_object('ok', false, 'reason', 'specialist_not_authorized'); end if;
  perform public._st_sweep(p_owner);
  if public.finance_payday_allowed(p_today) then
    v_day := p_today; v_why := 'payday_today';
  else
    select max(d::date) into v_day
      from pg_catalog.generate_series(p_today - 13, p_today - 1, interval '1 day') g(d)
     where public.finance_payday_allowed(d::date)
       and not exists (select 1 from public.finance_payday_checks c where c.owner_id = p_owner and c.payday = d::date);
    if v_day is null then return jsonb_build_object('ok', true, 'created', false, 'reason', 'no_payday_today'); end if;
    v_why := 'recovery_small_step'; v_catch := true;
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('st-payday:' || p_owner::text || ':' || v_day::text, 0));
  if exists (select 1 from public.finance_payday_checks where owner_id = p_owner and payday = v_day)
     or exists (select 1 from public.quest_purpose where owner_id = p_owner and rule_id = 'finance.payday_check.v1' and game_day = v_day) then
    return jsonb_build_object('ok', true, 'created', false, 'reason', 'already_exists', 'payday', v_day);
  end if;
  v_room := public._st_make_room(p_owner, 'finance', 1, v_auth.max_active);
  if v_room <> 'ok' then return jsonb_build_object('ok', false, 'reason', v_room); end if;
  v_state := public._st_state(p_owner, 'finance');
  insert into public.quests (owner_id, title, domain, cadence, scheduled_for, quest_type)
    values (p_owner, case when v_catch then 'Catch up: payday money check' else 'Complete my payday money check' end,
            'finance', 'once', p_today, 'scheduled')
    returning id into v_quest;
  insert into public.quest_instances (owner_id, quest_id, due_date) values (p_owner, v_quest, p_today) returning id into v_inst;
  insert into public.quest_purpose (instance_id, owner_id, quest_id, specialist_id, habit_key, assigned_by_code,
      supports_code, why_code, stage, completion_methods, priority, rule_id, game_day)
    values (v_inst, p_owner, v_quest, 'finance', 'payday_check', 'finance_director', 'payday_review', v_why,
      v_state.stage, array['self_reported', 'manual'], 1, 'finance.payday_check.v1', v_day);
  return jsonb_build_object('ok', true, 'created', true, 'catch_up', v_catch, 'payday', v_day, 'instance_id', v_inst, 'xp_awarded', 0);
end $$;
revoke all on function public._st_finance_generate(uuid, date) from public, anon, authenticated;

create or replace function public.specialist_generate_payday()
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare u uuid := auth.uid();
begin
  if u is null then raise exception 'Sign-in required'; end if;
  return public._st_finance_generate(u, public.quest_today());
end $$;
revoke all on function public.specialist_generate_payday() from public, anon;
grant execute on function public.specialist_generate_payday() to authenticated;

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
  -- Payday quests need a decision code and pay through complete_payday_check (exactly once).
  if p.rule_id = 'finance.payday_check.v1' then
    return jsonb_build_object('ok', false, 'status', 'use_payday_check', 'xp_awarded', 0);
  end if;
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
