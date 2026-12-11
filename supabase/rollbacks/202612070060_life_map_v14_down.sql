-- Reverse v14 map, milestones, levers, and due quests. Current map rows stay.

drop function if exists public.finance_due_board();
drop function if exists public.finance_next_due(date, integer);
drop function if exists public.life_clean_streak(uuid);
drop function if exists public.life_lever_tick(text, text);
drop function if exists public.life_lever_enable(text, text);
drop function if exists public.life_boss_reflect(uuid, text, text);
drop function if exists public.life_milestone_tag(uuid, uuid);
drop function if exists public.life_milestone_check(uuid, boolean);
drop function if exists public.life_milestone_add(uuid, text, text, date, integer);
alter table public.quests drop column if exists milestone_id;
alter table public.life_boss_fights drop column if exists reflection;
update public.life_boss_fights set status = 'abandoned' where status = 'carried';
alter table public.life_boss_fights drop constraint if exists life_boss_fights_status_check;
alter table public.life_boss_fights add constraint life_boss_fights_status_check
  check (status in ('active', 'won', 'abandoned'));
drop table if exists public.finance_card_autopay;
alter table public.finance_card_accounts drop column if exists closed;
drop table if exists public.life_lever_ticks;
drop table if exists public.life_daily_levers;
drop table if exists public.life_boss_milestones;
drop table if exists public.life_map_snapshots;

create or replace function public.life_map_save(p_anti text, p_vision text, p_identity text, p_mission text, p_constraints text[])
returns void language plpgsql security definer set search_path = ''
as $$
declare
  u uuid := auth.uid();
  v_items text[] := array[]::text[];
  v_item text;
begin
  if u is null then raise exception 'Sign-in required'; end if;
  if p_constraints is not null then
    foreach v_item in array p_constraints loop
      v_item := public.life_map_plain(v_item, 200);
      if v_item is not null then v_items := v_items || v_item; end if;
    end loop;
  end if;
  insert into public.life_maps(owner_id, anti_vision, vision, identity, mission_1y, constraints, updated_at)
  values (
    u,
    public.life_map_plain(p_anti, 2000),
    public.life_map_plain(p_vision, 2000),
    public.life_map_plain(p_identity, 2000),
    public.life_map_plain(p_mission, 2000),
    case when cardinality(v_items) = 0 then null else v_items end,
    pg_catalog.now()
  )
  on conflict (owner_id) do update set
    anti_vision = excluded.anti_vision,
    vision = excluded.vision,
    identity = excluded.identity,
    mission_1y = excluded.mission_1y,
    constraints = excluded.constraints,
    updated_at = pg_catalog.now();
end $$;

create or replace function public.life_map_board()
returns jsonb language plpgsql stable security definer set search_path = ''
as $$
declare
  u uuid := auth.uid();
  m public.life_maps%rowtype;
  v_found boolean;
begin
  if u is null then raise exception 'Sign-in required'; end if;
  select * into m from public.life_maps where owner_id = u;
  v_found := found;
  return pg_catalog.jsonb_build_object(
    'antiVision', case when v_found then m.anti_vision else null end,
    'vision', case when v_found then m.vision else null end,
    'identity', case when v_found then m.identity else null end,
    'mission1y', case when v_found then m.mission_1y else null end,
    'constraints', case when v_found and m.constraints is not null then to_jsonb(m.constraints) else null end,
    'fights', coalesce((
      select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
        'id', f.id, 'title', f.title, 'description', f.description,
        'startsOn', f.starts_on, 'endsOn', f.ends_on, 'status', f.status,
        'target', f.target_count,
        'done', (
          select count(*) from public.quest_instances i
          join public.quests q on q.id = i.quest_id
          where q.boss_fight_id = f.id and q.owner_id = u and i.status = 'completed' and i.completed_at is not null
            and (f.starts_on is null or public.quest_game_day(i.completed_at, public.quest_timezone(u)) >= f.starts_on)
            and (f.ends_on is null or public.quest_game_day(i.completed_at, public.quest_timezone(u)) <= f.ends_on)
        )
      ) order by f.created_at desc)
      from public.life_boss_fights f where f.owner_id = u
    ), '[]'::jsonb)
  );
end $$;
