-- Allow the Health specialist in set_specialist_authorization and specialist_memory_save.
-- Additive and reversible. TEST project only: njqwwimzrsunheehnnnt. Do not apply to production.
-- Only the allowlist changes ('companionship','finance' -> plus 'health'). Everything else is
-- identical to 202611280100_specialist_loop.sql. specialist_authorizations and specialist_memory
-- already allow 'health' in their CHECK constraints.
-- Reverse with supabase/rollbacks/202611280220_specialist_health_allowed_down.sql.

create or replace function public.set_specialist_authorization(p_specialist text, p_enabled boolean, p_max_active integer default 3)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare u uuid := auth.uid();
begin
  if u is null then raise exception 'Sign-in required'; end if;
  if p_specialist not in ('companionship', 'finance', 'health') then raise exception 'Specialist not available yet'; end if;
  if p_max_active is null or p_max_active not between 1 and 5 then raise exception 'Invalid cap'; end if;
  insert into public.specialist_authorizations (owner_id, specialist_id, enabled, max_active)
    values (u, p_specialist, coalesce(p_enabled, false), p_max_active)
  on conflict (owner_id, specialist_id) do update
    set enabled = excluded.enabled, max_active = excluded.max_active, updated_at = pg_catalog.now();
  return jsonb_build_object('ok', true, 'specialist', p_specialist, 'enabled', coalesce(p_enabled, false), 'max_active', p_max_active);
end $$;
revoke all on function public.set_specialist_authorization(text, boolean, integer) from public, anon;
grant execute on function public.set_specialist_authorization(text, boolean, integer) to authenticated;

create or replace function public.specialist_memory_save(
  p_specialist text, p_key text, p_kind text, p_epistemic text, p_body text)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare u uuid := auth.uid();
begin
  if u is null then raise exception 'Sign-in required'; end if;
  if p_specialist not in ('companionship', 'finance', 'health') then raise exception 'Specialist not available yet'; end if;
  -- Only the system can mark something Verified. The owner's own statements are Self-reported.
  if p_epistemic not in ('self_reported', 'interpretation', 'unknown') then raise exception 'Invalid status'; end if;
  if not public._st_text_ok(p_body) then raise exception 'Memory cannot include amounts or long numbers'; end if;
  insert into public.specialist_memory (owner_id, specialist_id, key, kind, epistemic_status, source_type, confidence, body, user_edited)
    values (u, p_specialist, p_key, p_kind, p_epistemic, 'manual', 'medium', btrim(p_body), true)
  on conflict (owner_id, specialist_id, key) do update
    set kind = excluded.kind, epistemic_status = excluded.epistemic_status, source_type = 'manual',
        body = excluded.body, status = 'active', user_edited = true,
        revision = public.specialist_memory.revision + 1, updated_at = pg_catalog.now();
  return jsonb_build_object('ok', true);
end $$;
revoke all on function public.specialist_memory_save(text, text, text, text, text) from public, anon;
grant execute on function public.specialist_memory_save(text, text, text, text, text) to authenticated;
