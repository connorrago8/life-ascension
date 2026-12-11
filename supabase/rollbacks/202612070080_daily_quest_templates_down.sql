-- Reverse reusable daily-lever templates without deleting quest rows or completion history.

drop trigger if exists life_lever_quest_completion on public.quest_instances;
drop function if exists public.life_lever_record_quest_completion();
drop function if exists public.life_lever_board();

-- Restore the original v14 check-off RPC before removing its template references.
create or replace function public.life_lever_enable(p_key text, p_title text)
returns void language plpgsql security definer set search_path = ''
as $$
declare u uuid := auth.uid();
begin
  if u is null then raise exception 'Sign-in required'; end if;
  insert into public.life_daily_levers(owner_id, lever_key, title)
  values (u, p_key, public.life_map_plain(p_title, 80))
  on conflict (owner_id, lever_key) do update set title = excluded.title;
end $$;
revoke all on function public.life_lever_enable(text, text) from public, anon;
grant execute on function public.life_lever_enable(text, text) to authenticated;

drop index if exists public.life_daily_levers_quest_unique;
alter table public.life_daily_levers drop column if exists quest_id;
alter table public.life_daily_levers drop column if exists template_id;
drop table if exists public.life_quest_templates;
