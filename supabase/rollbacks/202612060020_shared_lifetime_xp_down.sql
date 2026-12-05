-- Restore the three readers to their pre-shared bodies. Drops the shared total.

create or replace function public.get_lifetime_xp()
returns bigint
language sql
stable
set search_path = ''
as $$
  select (
    coalesce((select sum(amount) from public.xp_ledger where owner_id = (select auth.uid())), 0)
    + coalesce((select sum(amount) from public.xp_ledger_adjustments where owner_id = (select auth.uid())), 0)
    + coalesce((select sum(xp_awarded) from public.health_lights_out where owner_id = (select auth.uid())), 0)
    + coalesce((select sum(signed_delta) from public.quest_xp_corrections where owner_id = (select auth.uid())), 0)
  )::bigint
$$;
revoke all on function public.get_lifetime_xp() from public, anon;
grant execute on function public.get_lifetime_xp() to authenticated;

create or replace function public._companion_lifetime_xp(p_owner uuid)
returns bigint
language sql
stable
security definer
set search_path = ''
as $$
  select (
    coalesce((select sum(amount) from public.xp_ledger where owner_id = p_owner), 0)
    + coalesce((select sum(amount) from public.companion_xp_ledger where owner_id = p_owner), 0)
    + coalesce((select sum(amount) from public.xp_ledger_adjustments where owner_id = p_owner), 0)
    + coalesce((
      select sum(xp_awarded) from public.companion_activities
      where subject_id = p_owner and voided_at is null and ledger_id is null
    ), 0)
  )::bigint
$$;
revoke all on function public._companion_lifetime_xp(uuid) from public, anon, authenticated, service_role;

create or replace function public.crypt_level_for_owner(p_owner uuid)
returns integer
language plpgsql
stable
security definer
set search_path = ''
as $$
declare v_xp bigint; v_level integer := 1;
begin
  select coalesce(sum(amount), 0) into v_xp from public.xp_ledger where owner_id = p_owner;
  while v_level < 1000 and (5 * ((v_level + 1) * (v_level + 2) - 2)) / 2 <= v_xp loop
    v_level := v_level + 1;
  end loop;
  return v_level;
end
$$;
revoke all on function public.crypt_level_for_owner(uuid) from public, anon, authenticated;

drop function if exists public.lifetime_xp_total(uuid);
