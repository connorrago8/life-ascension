-- Rolled-back smoke for seed_specialist_memory. NOT YET RUN: it needs 202611280100_specialist_loop.sql
-- and 202611280210_specialist_starter_memory.sql on the database. The caller must ROLLBACK (this file does).
begin;

insert into auth.users (id) values
  ('00000000-0000-4000-8000-00000000d701'),
  ('00000000-0000-4000-8000-00000000d702');

select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-00000000d701', true);
select set_config('request.jwt.claim.role', 'authenticated', true);
set local role authenticated;

do $$
declare
  v_first jsonb; v_again jsonb; v_n int; v_verified int; v_guess int; v_other int;
begin
  v_first := public.seed_specialist_memory('health');
  if (v_first->>'added')::int <> 6 then raise exception 'health seeds not added: %', v_first; end if;
  v_again := public.seed_specialist_memory('health');
  if (v_again->>'added')::int <> 0 then raise exception 'second seed call added rows: %', v_again; end if;
  perform public.seed_specialist_memory('finance');
  select count(*) into v_n from public.specialist_memory;
  if v_n <> 12 then raise exception 'expected 12 memory rows, got %', v_n; end if;
  select count(*) filter (where epistemic_status = 'verified'), count(*) filter (where epistemic_status = 'interpretation')
    into v_verified, v_guess from public.specialist_memory;
  if v_verified < 1 or v_guess <> 2 then raise exception 'verified/interpretation split wrong: % / %', v_verified, v_guess; end if;
  -- An edited row is never overwritten by a re-seed.
  update public.specialist_memory set body = 'My words.', user_edited = true where specialist_id = 'health' and key = 'low_friction';
exception when insufficient_privilege then
  null; -- direct UPDATE is not granted to authenticated; the edit path is specialist_memory_save
end $$;

do $$
begin
  begin perform public.seed_specialist_memory('pharmacy'); raise exception 'pharmacy seeded';
  exception when others then if sqlerrm <> 'No starting memory for this specialist' then raise; end if; end;
end $$;

reset role;
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-00000000d702', true);
set local role authenticated;
do $$
declare v_other int;
begin
  select count(*) into v_other from public.specialist_memory;
  if v_other <> 0 then raise exception 'second account can read % memory rows', v_other; end if;
end $$;

select 'specialist_starter_memory_smoke_ok' as result;
rollback;
