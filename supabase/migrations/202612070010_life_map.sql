-- TEST only. Owner-only Life Map. Editing, fights, and tags pay nothing.
-- Reverse with supabase/rollbacks/202612070010_life_map.sql.

create table public.life_maps (
  owner_id uuid primary key references auth.users(id) on delete cascade,
  anti_vision text,
  vision text,
  identity text,
  mission_1y text,
  constraints text[],
  updated_at timestamptz not null default pg_catalog.now()
);
create table public.life_boss_fights (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 120),
  description text,
  starts_on date,
  ends_on date,
  target_count integer check (target_count is null or target_count > 0),
  status text not null default 'active' check (status in ('active', 'won', 'abandoned')),
  created_at timestamptz not null default pg_catalog.now(),
  finished_at timestamptz,
  check (ends_on is null or starts_on is null or ends_on >= starts_on)
);
create unique index life_boss_one_active on public.life_boss_fights (owner_id) where status = 'active';

alter table public.quests add column boss_fight_id uuid references public.life_boss_fights(id) on delete set null;

alter table public.life_maps enable row level security;
alter table public.life_boss_fights enable row level security;
create policy life_maps_owner_read on public.life_maps for select to authenticated using (owner_id = (select auth.uid()));
create policy life_boss_fights_owner_read on public.life_boss_fights for select to authenticated using (owner_id = (select auth.uid()));
revoke all on public.life_maps, public.life_boss_fights from public, anon, authenticated;
grant select on public.life_maps, public.life_boss_fights to authenticated;

create function public.life_map_plain(p_text text, p_max integer)
returns text language sql immutable set search_path = ''
as $$
  select nullif(pg_catalog.left(pg_catalog.btrim(pg_catalog.regexp_replace(coalesce(p_text, ''), '<[^>]*>', '', 'g')), p_max), '')
$$;
revoke all on function public.life_map_plain(text, integer) from public, anon, authenticated;

create function public.life_map_tag_guard()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if new.boss_fight_id is null then return new; end if;
  if not exists (
    select 1 from public.life_boss_fights f
    where f.id = new.boss_fight_id and f.owner_id = new.owner_id and f.status = 'active'
  ) then
    raise exception 'Not your boss fight';
  end if;
  return new;
end $$;
create trigger life_map_tag_guard
  before insert or update of boss_fight_id on public.quests
  for each row execute function public.life_map_tag_guard();

create function public.life_map_save(p_anti text, p_vision text, p_identity text, p_mission text, p_constraints text[])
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
revoke all on function public.life_map_save(text, text, text, text, text[]) from public, anon;
grant execute on function public.life_map_save(text, text, text, text, text[]) to authenticated;

create function public.life_boss_start(p_title text, p_description text, p_start date, p_end date, p_target integer)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare
  u uuid := auth.uid();
  v_title text;
  v_id uuid;
begin
  if u is null then raise exception 'Sign-in required'; end if;
  if exists (select 1 from public.life_boss_fights where owner_id = u and status = 'active') then
    raise exception 'One boss fight at a time';
  end if;
  v_title := public.life_map_plain(p_title, 120);
  if v_title is null then raise exception 'Invalid boss fight'; end if;
  if p_target is not null and p_target < 1 then raise exception 'Invalid boss fight'; end if;
  if p_start is not null and p_end is not null and p_end < p_start then raise exception 'Invalid boss fight'; end if;
  insert into public.life_boss_fights(owner_id, title, description, starts_on, ends_on, target_count)
  values (u, v_title, public.life_map_plain(p_description, 2000), p_start, p_end, p_target)
  returning id into v_id;
  return v_id;
end $$;
revoke all on function public.life_boss_start(text, text, date, date, integer) from public, anon;
grant execute on function public.life_boss_start(text, text, date, date, integer) to authenticated;

create function public.life_boss_finish(p_id uuid, p_status text)
returns void language plpgsql security definer set search_path = ''
as $$
declare u uuid := auth.uid();
begin
  if u is null then raise exception 'Sign-in required'; end if;
  if p_status not in ('won', 'abandoned') then raise exception 'Invalid boss fight'; end if;
  update public.life_boss_fights
  set status = p_status, finished_at = pg_catalog.now()
  where id = p_id and owner_id = u and status = 'active';
end $$;
revoke all on function public.life_boss_finish(uuid, text) from public, anon;
grant execute on function public.life_boss_finish(uuid, text) to authenticated;

create function public.life_map_tag(p_quest uuid, p_fight uuid)
returns void language plpgsql security definer set search_path = ''
as $$
declare u uuid := auth.uid();
begin
  if u is null then raise exception 'Sign-in required'; end if;
  if not exists (select 1 from public.quests where id = p_quest and owner_id = u) then
    raise exception 'Not your boss fight';
  end if;
  update public.quests set boss_fight_id = p_fight where id = p_quest and owner_id = u;
end $$;
revoke all on function public.life_map_tag(uuid, uuid) from public, anon;
grant execute on function public.life_map_tag(uuid, uuid) to authenticated;

create function public.life_map_board()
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
revoke all on function public.life_map_board() from public, anon;
grant execute on function public.life_map_board() to authenticated;
