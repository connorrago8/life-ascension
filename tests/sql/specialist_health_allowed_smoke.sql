-- Self-rolling-back smoke for 202611280220 (health allowed). Synthetic user. TEST only.
do $smoke$
declare
  a uuid := '00000000-0000-4000-8000-0000000e5b01';
  b uuid := '00000000-0000-4000-8000-0000000e5b02';
  r jsonb; n int; v_err text; out text := '';
begin
  insert into auth.users (id) values (a), (b);
  perform set_config('request.jwt.claim.sub', a::text, true);
  perform set_config('request.jwt.claim.role', 'authenticated', true);
  perform set_config('role', 'authenticated', true);
  r := public.set_specialist_authorization('health', true, 3);
  assert (r->>'ok')::boolean and r->>'specialist' = 'health', 'auth health: ' || r::text;
  r := public.specialist_memory_save('health', 'bedtime_pref', 'preference', 'self_reported', 'I like a quiet wind-down.');
  assert (r->>'ok')::boolean, 'memory health: ' || r::text;
  -- verified cannot be self-claimed; amounts rejected
  begin perform public.specialist_memory_save('health', 'x_fact', 'context', 'verified', 'nope'); raise exception 'verified allowed!';
  exception when others then assert sqlerrm = 'Invalid status', 'verified: ' || sqlerrm; end;
  begin perform public.specialist_memory_save('health', 'x_amt', 'context', 'self_reported', 'Spent $40 on food'); raise exception 'amount allowed!';
  exception when others then assert sqlerrm like 'Memory cannot include%', 'amount: ' || sqlerrm; end;
  -- other specialists still gated
  begin perform public.set_specialist_authorization('pharmacy', true, 3); raise exception 'pharmacy allowed!';
  exception when others then assert sqlerrm = 'Specialist not available yet', 'pharmacy: ' || sqlerrm; end;
  -- seed function from 0210 works for health and is idempotent
  r := public.seed_specialist_memory('health');
  assert (r->>'added')::int > 0, 'seed: ' || r::text;
  r := public.seed_specialist_memory('health');
  assert (r->>'added')::int = 0, 'seed replay: ' || r::text;
  -- another user cannot see it
  perform set_config('request.jwt.claim.sub', b::text, true);
  select count(*) into n from public.specialist_memory where owner_id = a; assert n = 0, 'B sees memory';
  select count(*) into n from public.specialist_authorizations where owner_id = a; assert n = 0, 'B sees auth';
  perform set_config('role', 'postgres', true);
  raise exception 'SMOKE_RESULT PASS: health allowed, verified/amount rejected, pharmacy gated, seed idempotent, other user sees 0';
exception when others then
  get stacked diagnostics v_err = message_text;
  if v_err like 'SMOKE_RESULT%' then raise exception '%', v_err; end if;
  raise exception 'SMOKE_RESULT FAIL: %', v_err;
end
$smoke$;
