-- Rolled-back smoke test for 202611280100_specialist_loop. Always ends with an exception,
-- so nothing it writes is kept. Replace the two ids with an active companion bond on TEST.
do $smoke$
declare
  v_owner uuid := '6e24d49b-5691-417c-8b15-3d83b3ce5033';
  v_comp uuid := 'c91e205f-7cde-4ef2-b7f3-3a901862b67e';
  out text := '';
  r jsonb; inst uuid; inst_b uuid; n int; x0 bigint; x1 bigint; x2 bigint;
  pr public.quest_purpose%rowtype;
  procedure_ok boolean;
begin
  -- helper: act as a signed-in user
  perform set_config('request.jwt.claims', json_build_object('sub', v_owner, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  r := public.set_specialist_authorization('companionship', true, 2); out := out || 'auth=' || r::text || E'\n';
  execute 'reset role';

  perform set_config('request.jwt.claims', json_build_object('sub', v_comp, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  r := public.assign_companion_quest_with_purpose('Smoke A dishes', null, null, '', 'daily', 'home_together', 2);
  out := out || 'assignA=' || (r - 'companion_quest_id' - 'instance_id')::text || E'\n';
  inst := (r->>'instance_id')::uuid;
  r := public.assign_companion_quest_with_purpose('Smoke A dishes', null, null, '', 'daily', 'home_together', 2);
  out := out || 'assignA_again idempotent=' || coalesce(r->>'idempotent','?') || E'\n';
  select count(*) into n from public.quest_purpose; out := out || 'companion_sees_purpose_rows=' || n || E'\n';
  select count(*) into n from public.specialist_memory; out := out || 'companion_sees_memory_rows=' || n || E'\n';
  execute 'reset role';

  perform set_config('request.jwt.claims', json_build_object('sub', v_owner, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  select * into pr from public.quest_purpose where instance_id = inst;
  out := out || format('purpose by=%s supports=%s why=%s stage=%s methods=%s', pr.assigned_by_code, pr.supports_code, pr.why_code, pr.stage, pr.completion_methods) || E'\n';
  r := public.complete_assigned_quest_from_claim(inst, 'intention', gen_random_uuid()); out := out || 'claim_intention=' || (r->>'status') || E'\n';
  r := public.complete_assigned_quest_from_claim(inst, 'negated', gen_random_uuid()); out := out || 'claim_negated=' || (r->>'status') || E'\n';
  r := public.complete_assigned_quest_from_claim(inst, 'uncertain', gen_random_uuid()); out := out || 'claim_uncertain=' || (r->>'status') || E'\n';
  r := public.complete_assigned_quest(inst, 'estimated', 'sensor', gen_random_uuid()); out := out || 'estimated=' || (r->>'status') || E'\n';
  x0 := public.get_lifetime_xp();
  r := public.complete_assigned_quest_from_claim(inst, 'completed', gen_random_uuid()); out := out || 'claim_completed ok=' || (r->>'ok') || ' xp=' || coalesce(r->>'xp_awarded','?') || E'\n';
  x1 := public.get_lifetime_xp();
  r := public.complete_assigned_quest_from_claim(inst, 'completed', gen_random_uuid()); out := out || 'second_completion already=' || coalesce(r->>'already','?') || ' xp=' || (r->>'xp_awarded') || E'\n';
  out := out || 'lifetime_delta_after_complete=' || (x1 - x0) || ' after_repeat=' || (public.get_lifetime_xp() - x0) || E'\n';
  r := public.correct_assigned_completion(inst, 'marked_in_error', gen_random_uuid()); out := out || 'correct=' || (r - 'message')::text || E'\n';
  x2 := public.get_lifetime_xp(); out := out || 'lifetime_delta_after_correction=' || (x2 - x0) || E'\n';
  begin
    update public.quest_xp_corrections set reason_code = 'x' where instance_id = inst;
    get diagnostics n = row_count; out := out || 'correction_update_rows=' || n || E'\n';
  exception when others then out := out || 'correction_update_blocked=' || sqlerrm || E'\n'; end;
  begin
    r := public.specialist_memory_save('companionship', 'budget_note', 'context', 'self_reported', 'Spent $40');
    out := out || 'memory_dollar=ACCEPTED(bad)' || E'\n';
  exception when others then out := out || 'memory_dollar_blocked' || E'\n'; end;
  begin
    r := public.specialist_memory_save('companionship', 'evening_pref', 'preference', 'verified', 'Likes evenings');
    out := out || 'memory_self_verified=ACCEPTED(bad)' || E'\n';
  exception when others then out := out || 'memory_self_verified_blocked' || E'\n'; end;
  r := public.specialist_memory_save('companionship', 'evening_pref', 'preference', 'self_reported', 'Short evening quests work best');
  out := out || 'memory_save=' || r::text || E'\n';
  execute 'reset role';

  -- inflation guardrail (cap 2)
  perform set_config('request.jwt.claims', json_build_object('sub', v_comp, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  r := public.assign_companion_quest_with_purpose('Smoke B walk', null, null, '', 'daily', 'shared_time', 3); out := out || 'B=' || coalesce(r->>'ok','') || coalesce(r->>'reason','') || E'\n';
  r := public.assign_companion_quest_with_purpose('Smoke C call', null, null, '', 'daily', 'shared_time', 2); out := out || 'C=' || coalesce(r->>'ok','') || coalesce(r->>'reason','') || E'\n';
  r := public.assign_companion_quest_with_purpose('Smoke D low', null, null, '', 'daily', 'general', 3); out := out || 'D(prio3,cap full)=' || coalesce(r->>'ok','') || coalesce(r->>'reason','') || E'\n';
  r := public.assign_companion_quest_with_purpose('Smoke E high', null, null, '', 'daily', 'general', 1); out := out || 'E(prio1)=' || coalesce(r->>'ok','') || coalesce(r->>'reason','') || E'\n';
  execute 'reset role';
  select count(*) into n from public.quest_purpose where owner_id = v_owner and state = 'replaced' and retired_reason = 'replaced_by_higher_priority';
  out := out || 'replaced_rows=' || n || E'\n';
  select count(*) into n from public.quest_purpose where owner_id = v_owner and specialist_id = 'companionship' and state = 'active';
  out := out || 'active_after=' || n || E'\n';

  perform set_config('request.jwt.claims', json_build_object('sub', v_owner, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  r := public.specialist_evaluate('companionship'); out := out || 'evaluate=' || r::text || E'\n';
  execute 'reset role';

  raise exception 'SMOKE_ROLLBACK%', E'\n' || out;
end $smoke$;
