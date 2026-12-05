-- TEST only. Cap the streak bonus at 25 percent. Does not rewrite xp_ledger.
-- Reverse with supabase/rollbacks/202612060010_quest_streak_xp_cap_down.sql.

create or replace function public.quest_streak_xp(p_base integer, p_fire integer, p_first boolean)
returns integer
language sql
immutable
strict
set search_path = ''
as $$
  select case
    when p_first then p_base
    else ((p_base::bigint * least(100 + 10 * greatest(p_fire, 0), 125) + 50) / 100)::integer
  end
$$;

revoke all on function public.quest_streak_xp(integer, integer, boolean) from public, anon;
grant execute on function public.quest_streak_xp(integer, integer, boolean) to authenticated;
