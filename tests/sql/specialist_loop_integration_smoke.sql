-- Rolled-back smoke for 202611280100_specialist_loop + privacy/exactly-once checks.
-- Single DO block that ALWAYS ends by raising SMOKE_RESULT, so nothing persists.
-- Synthetic users only. Run on TEST (njqwwimzrsunheehnnnt) only.
do $smoke$
declare
  a uuid := '00000000-0000-4000-8000-0000000e5a01'; -- player
  b uuid := '00000000-0000-4000-8000-0000000e5a02'; -- companion (Izzy)
  r jsonb; inst uuid; cqid uuid;
  xp0 bigint; xp1 bigint; xp2 bigint; xp3 bigint; xp4 bigint; awarded int;
  n int; out text := '';
  v_err text;
begin
  insert into auth.users (id) values (a), (b);
  insert into public.companion_bonds(id, inviter_id, companion_id, status, token_hash, expires_at, accepted_at)
    values ('00000000-0000-4000-8000-0000000e5ab1', a, b, 'active', 'specialist-loop-smoke', now() + interval '1 day', now());
  -- Owner-only sensitive rows for A (synthetic; amount only lives in finance_transactions).
  insert into public.finance_transactions (owner_id, source, external_id, posted_on, merchant, category, account_label, amount, row_hash, import_id)
    values (a, 'csv', 'smoke-1', current_date, 'Synthetic Store', 'Test', 'Test acct', 12.34, repeat('a', 64), gen_random_uuid());

  -- === A authorizes Izzy ===
  perform set_config('request.jwt.claim.sub', a::text, true);
  perform set_config('request.jwt.claim.role', 'authenticated', true);
  perform set_config('role', 'authenticated', true);
  r := public.set_specialist_authorization('companionship', true, 3);
  assert (r->>'ok')::boolean, 'auth: ' || r::text;
  xp0 := public.get_lifetime_xp();

  -- === OBSERVE/ASSIGN: Izzy (B) assigns A a quest with purpose ===
  perform set_config('request.jwt.claim.sub', b::text, true);
  r := public.assign_companion_quest_with_purpose('Take a short walk together', null, public.quest_today(), null, 'once', 'shared_time', 2);
  assert (r->>'ok')::boolean and (r->>'xp_awarded')::int = 0, 'assign: ' || r::text;
  inst := (r->>'instance_id')::uuid; cqid := (r->>'companion_quest_id')::uuid;
  out := out || 'assign=ok why=' || (r->>'why') || ' stage=' || (r->>'stage') || '; ';

  -- === A sees the purpose contract ===
  perform set_config('request.jwt.claim.sub', a::text, true);
  select count(*) into n from public.quest_purpose
   where instance_id = inst and assigned_by_code = 'companion' and supports_code = 'shared_time'
     and why_code is not null and stage is not null and cardinality(completion_methods) > 0;
  assert n = 1, 'purpose not visible to owner';

  -- === COMPLETE: estimated evidence cannot auto-complete ===
  r := public.complete_assigned_quest(inst, 'estimated', 'journal', gen_random_uuid());
  assert r->>'status' = 'needs_confirmation' and (r->>'xp_awarded')::int = 0, 'estimated: ' || r::text;
  r := public.complete_assigned_quest_from_claim(inst, 'intention', gen_random_uuid());
  assert r->>'status' = 'no_action', 'intention claim: ' || r::text;

  -- === COMPLETE: explicit self-report pays once ===
  r := public.complete_assigned_quest_from_claim(inst, 'completed', '00000000-0000-4000-8000-0000000e5ac1');
  assert (r->>'ok')::boolean, 'complete: ' || r::text;
  xp1 := public.get_lifetime_xp(); awarded := xp1 - xp0;
  assert awarded > 0, 'no XP awarded: ' || r::text;
  out := out || 'complete_xp=' || awarded || '; ';
  -- replay same request + new request => 0
  r := public.complete_assigned_quest_from_claim(inst, 'completed', '00000000-0000-4000-8000-0000000e5ac1');
  assert coalesce((r->>'already')::boolean, false) and (r->>'xp_awarded')::int = 0, 'replay1: ' || r::text;
  r := public.complete_assigned_quest(inst, 'self_reported', 'manual', gen_random_uuid());
  assert coalesce((r->>'already')::boolean, false) and (r->>'xp_awarded')::int = 0, 'replay2: ' || r::text;
  assert public.get_lifetime_xp() = xp1, 'replay changed XP';
  out := out || 'replay_xp=0; ';

  -- === CORRECTION: transparent append-only reversal ===
  r := public.correct_assigned_completion(inst, 'marked_in_error', '00000000-0000-4000-8000-0000000e5ac2');
  assert (r->>'ok')::boolean and (r->>'xp_delta')::int = -awarded, 'correct: ' || r::text;
  xp2 := public.get_lifetime_xp();
  assert xp2 = xp0, 'correction did not net to baseline';
  r := public.correct_assigned_completion(inst, 'marked_in_error', '00000000-0000-4000-8000-0000000e5ac2');
  assert (r->>'already')::boolean, 'correction replay: ' || r::text;
  assert public.get_lifetime_xp() = xp2, 'correction replay changed XP';
  -- legit re-completion restores exactly once
  r := public.complete_assigned_quest(inst, 'self_reported', 'manual', '00000000-0000-4000-8000-0000000e5ac3');
  xp3 := public.get_lifetime_xp();
  assert xp3 = xp1, 'recomplete expected ' || xp1 || ' got ' || xp3 || ' r=' || r::text;
  select count(*) into n from public.quest_xp_corrections where instance_id = inst;
  out := out || 'correction_rows=' || n || ' recomplete_restored=' || coalesce(r->>'restored','?') || '; ';

  -- === EVALUATE/ADAPT ===
  r := public.specialist_evaluate('companionship');
  assert (r->>'ok')::boolean, 'evaluate: ' || r::text;
  out := out || 'evaluate=' || (r->>'outcome') || '; ';

  -- === PRIVACY: companion B cannot read A's health/finance/specialist rows ===
  perform set_config('request.jwt.claim.sub', b::text, true);
  select count(*) into n from public.finance_transactions where owner_id = a; assert n = 0, 'B sees finance_transactions';
  select count(*) into n from public.quest_purpose where owner_id = a; assert n = 0, 'B sees quest_purpose';
  select count(*) into n from public.specialist_memory where owner_id = a; assert n = 0, 'B sees specialist_memory';
  select count(*) into n from public.quest_xp_corrections where owner_id = a; assert n = 0, 'B sees corrections';
  begin
    select count(*) into n from public.health_lights_out where owner_id = a; assert n = 0, 'B sees lights_out';
    select count(*) into n from public.nutrition_entries where owner_id = a; assert n = 0, 'B sees nutrition';
  exception when insufficient_privilege then null; end;
  out := out || 'companion_reads_A=0; ';

  -- === ANON: token-gated ingest functions fail closed with a bogus token ===
  perform set_config('request.jwt.claim.sub', '', true);
  perform set_config('request.jwt.claim.role', 'anon', true);
  perform set_config('role', 'anon', true);
  begin r := public.import_monarch_transactions('bogus-token-0000000000000000', gen_random_uuid(), '[]'::jsonb); out := out || 'anon_monarch=' || left(r::text, 80) || '; ';
  exception when others then out := out || 'anon_monarch=rejected(' || left(sqlerrm, 40) || '); '; end;
  begin r := public.ingest_apple_health('bogus-token-0000000000000000', gen_random_uuid(), now() - interval '8 hours', now(), 'asleep', 'smoke'); out := out || 'anon_sleep=' || left(r::text, 80) || '; ';
  exception when others then out := out || 'anon_sleep=rejected(' || left(sqlerrm, 40) || '); '; end;
  begin r := public.complete_assigned_quest(inst, 'self_reported', 'manual', gen_random_uuid()); out := out || 'anon_complete=ALLOWED!; ';
  exception when insufficient_privilege then out := out || 'anon_complete=denied; '; end;
  begin select count(*) into n from public.finance_transactions; out := out || 'anon_fin_rows=' || n || '; ';
  exception when insufficient_privilege then out := out || 'anon_fin=denied; '; end;
  perform set_config('role', 'postgres', true);
  select count(*) into n from public.health_sleep_ingest where owner_id in (a, b);
  out := out || 'sleep_rows_written=' || n || '; ';

  raise exception 'SMOKE_RESULT PASS: %', out;
exception when others then
  get stacked diagnostics v_err = message_text;
  if v_err like 'SMOKE_RESULT%' then raise exception '%', v_err; end if;
  raise exception 'SMOKE_RESULT FAIL: % | progress: %', v_err, out;
end
$smoke$;
