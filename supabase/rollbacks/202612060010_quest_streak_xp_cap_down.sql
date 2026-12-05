-- Restore the uncapped half-up streak function from 202611060001.

create or replace function public.quest_streak_xp(p_base integer, p_fire integer, p_first boolean)
returns integer
language sql
immutable
strict
set search_path = ''
as $$
  select case
    when p_first then p_base
    else ((p_base::bigint * (10 + greatest(p_fire, 0)) + 5) / 10)::integer
  end
$$;

revoke all on function public.quest_streak_xp(integer, integer, boolean) from public, anon;
grant execute on function public.quest_streak_xp(integer, integer, boolean) to authenticated;
