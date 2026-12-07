-- TEST only. Life Map snapshots, milestone-weighted boss fights, daily levers, and card due quests.
-- Edits append history. Nothing here writes XP. Reverse with the matching rollback.

create table public.life_map_snapshots (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  anti_vision text,
  vision text,
  identity text,
  mission_1y text,
  constraints text[],
  saved_at timestamptz not null default pg_catalog.now()
);

create table public.life_boss_milestones (
  id uuid primary key default gen_random_uuid(),
  fight_id uuid not null references public.life_boss_fights(id) on delete cascade,
  owner_id uuid not null references auth.users(id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 120),
  success_condition text,
  due_on date,
  weight integer not null default 1 check (weight > 0),
  position smallint not null default 1 check (position between 1 and 3),
  completed_at timestamptz,
  unique (fight_id, position)
);

alter table public.life_boss_fights add column reflection text;
alter table public.quests add column milestone_id uuid references public.life_boss_milestones(id) on delete set null;

do $$
declare c name;
begin
  select conname into c from pg_catalog.pg_constraint
  where conrelid = 'public.life_boss_fights'::regclass and contype = 'c'
    and pg_catalog.pg_get_constraintdef(oid) like '%abandoned%';
  if c is not null then execute format('alter table public.life_boss_fights drop constraint %I', c); end if;
end $$;
alter table public.life_boss_fights add constraint life_boss_fights_status_check
  check (status in ('active', 'won', 'abandoned', 'carried'));

create table public.life_daily_levers (
  owner_id uuid not null references auth.users(id) on delete cascade,
  lever_key text not null check (lever_key in ('lights_out', 'clean_day', 'money_move', 'izzy_moment', 'move_20')),
  title text not null,
  primary key (owner_id, lever_key)
);

create table public.life_lever_ticks (
  owner_id uuid not null references auth.users(id) on delete cascade,
  lever_key text not null,
  game_day date not null,
  kind text not null check (kind in ('done', 'slip', 'urge')),
  created_at timestamptz not null default pg_catalog.now(),
  primary key (owner_id, lever_key, game_day)
);

alter table public.finance_card_accounts add column if not exists closed boolean not null default false;
create table public.finance_card_autopay (
  id uuid primary key default gen_random_uuid(),
  card_id uuid not null references public.finance_card_accounts(id) on delete cascade,
  day integer check (day is null or day between 1 and 31)
);

alter table public.life_map_snapshots enable row level security;
alter table public.life_boss_milestones enable row level security;
alter table public.life_daily_levers enable row level security;
alter table public.life_lever_ticks enable row level security;
alter table public.finance_card_autopay enable row level security;
create policy life_map_snapshots_owner on public.life_map_snapshots for select to authenticated using (owner_id = (select auth.uid()));
create policy life_boss_milestones_owner on public.life_boss_milestones for select to authenticated using (owner_id = (select auth.uid()));
create policy life_daily_levers_owner on public.life_daily_levers for select to authenticated using (owner_id = (select auth.uid()));
create policy life_lever_ticks_owner on public.life_lever_ticks for select to authenticated using (owner_id = (select auth.uid()));
create policy finance_card_autopay_owner on public.finance_card_autopay for select to authenticated using (
  exists (select 1 from public.finance_card_accounts c where c.id = card_id and c.owner_id = (select auth.uid()))
);
revoke all on public.life_map_snapshots, public.life_boss_milestones, public.life_daily_levers, public.life_lever_ticks, public.finance_card_autopay from public, anon, authenticated;
grant select on public.life_map_snapshots, public.life_boss_milestones, public.life_daily_levers, public.life_lever_ticks, public.finance_card_autopay to authenticated;

create or replace function public.life_map_save(p_anti text, p_vision text, p_identity text, p_mission text, p_constraints text[])
returns void language plpgsql security definer set search_path = ''
as $$
declare
  u uuid := auth.uid();
  v_items text[] := array[]::text[];
  v_item text;
  v_anti text;
  v_vision text;
  v_identity text;
  v_mission text;
begin
  if u is null then raise exception 'Sign-in required'; end if;
  if p_constraints is not null then
    foreach v_item in array p_constraints loop
      v_item := public.life_map_plain(v_item, 200);
      if v_item is not null then v_items := v_items || v_item; end if;
    end loop;
  end if;
  v_anti := public.life_map_plain(p_anti, 2000);
  v_vision := public.life_map_plain(p_vision, 2000);
  v_identity := public.life_map_plain(p_identity, 2000);
  v_mission := public.life_map_plain(p_mission, 2000);
  insert into public.life_map_snapshots(owner_id, anti_vision, vision, identity, mission_1y, constraints)
  values (u, v_anti, v_vision, v_identity, v_mission, case when cardinality(v_items) = 0 then null else v_items end);
  insert into public.life_maps(owner_id, anti_vision, vision, identity, mission_1y, constraints, updated_at)
  values (u, v_anti, v_vision, v_identity, v_mission, case when cardinality(v_items) = 0 then null else v_items end, pg_catalog.now())
  on conflict (owner_id) do update set
    anti_vision = excluded.anti_vision,
    vision = excluded.vision,
    identity = excluded.identity,
    mission_1y = excluded.mission_1y,
    constraints = excluded.constraints,
    updated_at = pg_catalog.now();
end $$;

create function public.life_milestone_add(p_fight uuid, p_title text, p_condition text, p_due date, p_weight integer)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare u uuid := auth.uid(); v_pos integer; v_id uuid; v_title text;
begin
  if u is null then raise exception 'Sign-in required'; end if;
  if not exists (select 1 from public.life_boss_fights where id = p_fight and owner_id = u and status = 'active') then
    raise exception 'Not your boss fight';
  end if;
  select count(*) into v_pos from public.life_boss_milestones where fight_id = p_fight;
  if v_pos >= 3 then raise exception 'Three milestones maximum'; end if;
  v_title := public.life_map_plain(p_title, 120);
  if v_title is null then raise exception 'Invalid milestone'; end if;
  insert into public.life_boss_milestones(fight_id, owner_id, title, success_condition, due_on, weight, position)
  values (p_fight, u, v_title, public.life_map_plain(p_condition, 300), p_due, coalesce(nullif(p_weight, 0), 1), v_pos + 1)
  returning id into v_id;
  return v_id;
end $$;
revoke all on function public.life_milestone_add(uuid, text, text, date, integer) from public, anon;
grant execute on function public.life_milestone_add(uuid, text, text, date, integer) to authenticated;

create function public.life_milestone_check(p_id uuid, p_done boolean)
returns void language plpgsql security definer set search_path = ''
as $$
declare u uuid := auth.uid();
begin
  if u is null then raise exception 'Sign-in required'; end if;
  update public.life_boss_milestones
  set completed_at = case when p_done then pg_catalog.now() else null end
  where id = p_id and owner_id = u;
end $$;
revoke all on function public.life_milestone_check(uuid, boolean) from public, anon;
grant execute on function public.life_milestone_check(uuid, boolean) to authenticated;

create function public.life_milestone_tag(p_quest uuid, p_milestone uuid)
returns void language plpgsql security definer set search_path = ''
as $$
declare u uuid := auth.uid(); v_fight uuid;
begin
  if u is null then raise exception 'Sign-in required'; end if;
  select fight_id into v_fight from public.life_boss_milestones where id = p_milestone and owner_id = u;
  if v_fight is null then raise exception 'Not your boss fight'; end if;
  update public.quests set milestone_id = p_milestone, boss_fight_id = v_fight
  where id = p_quest and owner_id = u;
  if not found then raise exception 'Not your boss fight'; end if;
end $$;
revoke all on function public.life_milestone_tag(uuid, uuid) from public, anon;
grant execute on function public.life_milestone_tag(uuid, uuid) to authenticated;

create function public.life_boss_reflect(p_id uuid, p_status text, p_reflection text)
returns void language plpgsql security definer set search_path = ''
as $$
declare u uuid := auth.uid(); v_note text;
begin
  if u is null then raise exception 'Sign-in required'; end if;
  if p_status not in ('won', 'abandoned', 'carried') then raise exception 'Invalid boss fight'; end if;
  v_note := public.life_map_plain(p_reflection, 500);
  if p_status = 'won' and v_note is null then raise exception 'What changed?'; end if;
  update public.life_boss_fights
  set status = p_status, finished_at = pg_catalog.now(), reflection = v_note
  where id = p_id and owner_id = u and status = 'active';
end $$;
revoke all on function public.life_boss_reflect(uuid, text, text) from public, anon;
grant execute on function public.life_boss_reflect(uuid, text, text) to authenticated;

create function public.life_lever_enable(p_key text, p_title text)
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

create function public.life_lever_tick(p_key text, p_kind text)
returns void language plpgsql security definer set search_path = ''
as $$
declare u uuid := auth.uid(); v_day date;
begin
  if u is null then raise exception 'Sign-in required'; end if;
  if p_key = 'lights_out' then raise exception 'Lights Out uses its own record'; end if;
  if p_kind not in ('done', 'slip', 'urge') then raise exception 'Invalid lever'; end if;
  if p_kind = 'urge' and p_key <> 'clean_day' then raise exception 'Invalid lever'; end if;
  v_day := public.quest_game_day(pg_catalog.now(), public.quest_timezone(u));
  insert into public.life_lever_ticks(owner_id, lever_key, game_day, kind)
  values (u, p_key, v_day, p_kind)
  on conflict (owner_id, lever_key, game_day) do update set kind = excluded.kind;
end $$;
revoke all on function public.life_lever_tick(text, text) from public, anon;
grant execute on function public.life_lever_tick(text, text) to authenticated;

create function public.life_clean_streak(p_owner uuid)
returns integer language plpgsql stable security definer set search_path = ''
as $$
declare v_day date; v_kind text; n integer := 0; guard integer := 0;
begin
  v_day := public.quest_game_day(pg_catalog.now(), public.quest_timezone(p_owner));
  select kind into v_kind from public.life_lever_ticks
  where owner_id = p_owner and lever_key = 'clean_day' and game_day = v_day;
  if v_kind = 'slip' then return 0; end if;
  if v_kind is null then v_day := v_day - 1; end if;
  while guard < 400 loop
    guard := guard + 1;
    select kind into v_kind from public.life_lever_ticks
    where owner_id = p_owner and lever_key = 'clean_day' and game_day = v_day;
    if v_kind in ('done', 'urge') then
      n := n + 1;
      v_day := v_day - 1;
    else
      exit;
    end if;
  end loop;
  return n;
end $$;
revoke all on function public.life_clean_streak(uuid) from public, anon, authenticated;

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
    'snapshots', (select count(*) from public.life_map_snapshots where owner_id = u),
    'cleanStreak', public.life_clean_streak(u),
    'moneyMove', exists (
      select 1 from public.finance_transactions t
      where t.owner_id = u and t.pending = false and t.amount < 0
        and t.posted_on = public.quest_game_day(pg_catalog.now(), public.quest_timezone(u))
        and (t.category ~* 'savings|debt|credit card payment|loan repayment' or t.merchant ~* 'savings|debt')
    ),
    'levers', coalesce((
      select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('key', l.lever_key, 'title', l.title) order by l.lever_key)
      from public.life_daily_levers l where l.owner_id = u
    ), '[]'::jsonb),
    'fights', coalesce((
      select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
        'id', f.id, 'title', f.title, 'description', f.description,
        'startsOn', f.starts_on, 'endsOn', f.ends_on, 'status', f.status,
        'reflection', f.reflection,
        'target', f.target_count,
        'done', (
          select count(*) from public.quest_instances i
          join public.quests q on q.id = i.quest_id
          where q.boss_fight_id = f.id and q.owner_id = u and i.status = 'completed' and i.completed_at is not null
            and (f.starts_on is null or public.quest_game_day(i.completed_at, public.quest_timezone(u)) >= f.starts_on)
            and (f.ends_on is null or public.quest_game_day(i.completed_at, public.quest_timezone(u)) <= f.ends_on)
        ),
        'milestones', coalesce((
          select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
            'id', ms.id, 'title', ms.title, 'condition', ms.success_condition,
            'dueOn', ms.due_on, 'weight', ms.weight, 'done', ms.completed_at is not null,
            'evidence', coalesce((
              select pg_catalog.jsonb_agg(q.title order by q.title)
              from public.quests q where q.milestone_id = ms.id and q.owner_id = u
            ), '[]'::jsonb)
          ) order by ms.position)
          from public.life_boss_milestones ms where ms.fight_id = f.id
        ), '[]'::jsonb)
      ) order by f.created_at desc)
      from public.life_boss_fights f where f.owner_id = u
    ), '[]'::jsonb)
  );
end $$;

create function public.finance_next_due(p_today date, p_due_day integer)
returns date language plpgsql immutable set search_path = ''
as $$
declare v_due date; v_last integer;
begin
  v_last := extract(day from (date_trunc('month', p_today) + interval '1 month - 1 day'))::integer;
  v_due := date_trunc('month', p_today)::date + (least(p_due_day, v_last) - 1);
  if p_today > v_due + 2 then
    v_last := extract(day from (date_trunc('month', p_today) + interval '2 month - 1 day'))::integer;
    if ((date_trunc('month', p_today) + interval '1 month')::date + (least(p_due_day, v_last) - 1)) - p_today <= 7 then
      v_due := (date_trunc('month', p_today) + interval '1 month')::date + (least(p_due_day, v_last) - 1);
    end if;
  end if;
  return v_due;
end $$;
revoke all on function public.finance_next_due(date, integer) from public, anon, authenticated;

create function public.finance_due_board()
returns jsonb language plpgsql stable security definer set search_path = ''
as $$
declare
  u uuid := auth.uid();
  v_today date;
  v_verified boolean;
begin
  if u is null then raise exception 'Sign-in required'; end if;
  if public.finance_caller_is_companion() then raise exception 'Finance is owner-only' using errcode = '42501'; end if;
  v_today := public.quest_game_day(pg_catalog.now(), public.quest_timezone(u));
  select exists (select 1 from public.finance_card_accounts where owner_id = u)
    and not exists (select 1 from public.finance_card_accounts where owner_id = u and (verified is not true or due_day is null))
  into v_verified;
  return pg_catalog.jsonb_build_object(
    'f0', not v_verified,
    'quests', coalesce((
      select pg_catalog.jsonb_agg(capped.item order by capped.due)
      from (
        select pg_catalog.jsonb_build_object(
          'issuer', s.issuer, 'dueDay', s.due_day, 'closed', s.closed, 'due', s.due, 'state', s.state, 'autopayDays', s.autopay
        ) as item, s.due
        from (
          select c.issuer, c.due_day, c.closed, public.finance_next_due(v_today, c.due_day) as due,
            case
              when exists (
                select 1 from public.finance_transactions t
                where t.owner_id = u and t.pending = false and t.amount < 0
                  and t.posted_on between public.finance_next_due(v_today, c.due_day) - 7 and public.finance_next_due(v_today, c.due_day) + 2
                  and (t.merchant ilike '%' || c.issuer || '%' or t.category ilike '%' || c.issuer || '%' or t.account_label ilike '%' || c.issuer || '%')
              ) then 'completed'
              when public.finance_next_due(v_today, c.due_day) - v_today > 7 then 'hidden'
              when public.finance_next_due(v_today, c.due_day) - v_today >= 4 then 'locked'
              when public.finance_next_due(v_today, c.due_day) - v_today >= 0 then 'visible'
              when v_today <= public.finance_next_due(v_today, c.due_day) + 2 then 'grace'
              else 'missing'
            end as state,
            coalesce((select pg_catalog.jsonb_agg(coalesce(to_jsonb(a.day), 'null'::jsonb)) from public.finance_card_autopay a where a.card_id = c.id), '[]'::jsonb) as autopay
          from public.finance_card_accounts c
          where c.owner_id = u and c.due_day is not null and c.verified
        ) s
        where s.state in ('visible', 'grace', 'missing', 'completed')
        order by s.due
        limit 3
      ) capped
    ), '[]'::jsonb)
  );
end $$;
revoke all on function public.finance_due_board() from public, anon;
grant execute on function public.finance_due_board() to authenticated;
