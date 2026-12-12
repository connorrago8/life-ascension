-- Izzy's daily games and check-in. Each person earns their OWN XP, once per game per game day.
-- Additive: one new table, three functions, and lifetime_xp_total gains one more term. Rollback:
-- supabase/rollbacks/20261211213000_companion_daily_games_down.sql. No shared XP, no negative XP, nothing random.

create table if not exists public.companion_daily_plays (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  game_day date not null,
  game text not null check (game in ('checkin', 'word', 'memory', 'number', 'wordle')),
  xp_awarded integer not null check (xp_awarded between 0 and 10),
  detail jsonb not null default '{}'::jsonb check (pg_catalog.length(detail::text) <= 2000),
  created_at timestamptz not null default pg_catalog.now(),
  unique (owner_id, game_day, game)
);
create index if not exists companion_daily_plays_owner_idx on public.companion_daily_plays (owner_id, game_day);
alter table public.companion_daily_plays enable row level security;
drop policy if exists companion_daily_plays_read on public.companion_daily_plays;
create policy companion_daily_plays_read on public.companion_daily_plays
  for select to authenticated using (owner_id = (select auth.uid()));
revoke all on public.companion_daily_plays from public, anon, authenticated;
grant select on public.companion_daily_plays to authenticated;

-- Server copy of lib/izzyCompanion/config.ts (tests keep them in step).
create or replace function public._companion_daily_game_xp(p_game text)
returns integer language sql immutable set search_path = '' as $$
  select case p_game when 'checkin' then 1 when 'word' then 3 when 'memory' then 2 when 'number' then 2 when 'wordle' then 3 else 0 end
$$;
revoke all on function public._companion_daily_game_xp(text) from public, anon, authenticated;

create or replace function public.companion_daily_status()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  u uuid := auth.uid();
  v_today date;
  v_cursor date;
  v_streak integer := 0;
begin
  if u is null then raise exception 'Sign-in required'; end if;
  v_today := public.quest_game_day(pg_catalog.now(), public.quest_timezone(u));
  v_cursor := v_today;
  if not exists (select 1 from public.companion_daily_plays where owner_id = u and game_day = v_cursor) then
    v_cursor := v_cursor - 1;
  end if;
  while v_streak < 3660 and exists (select 1 from public.companion_daily_plays where owner_id = u and game_day = v_cursor) loop
    v_streak := v_streak + 1;
    v_cursor := v_cursor - 1;
  end loop;
  return pg_catalog.jsonb_build_object(
    'gameDay', v_today,
    'streak', v_streak,
    'played', coalesce((select pg_catalog.jsonb_agg(game order by game) from public.companion_daily_plays where owner_id = u and game_day = v_today), '[]'::jsonb),
    'xpToday', coalesce((select sum(xp_awarded) from public.companion_daily_plays where owner_id = u and game_day = v_today), 0)
  );
end
$$;
revoke all on function public.companion_daily_status() from public, anon;
grant execute on function public.companion_daily_status() to authenticated;

create or replace function public.companion_daily_play(p_game text, p_detail jsonb default '{}'::jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  u uuid := auth.uid();
  v_today date;
  v_xp integer;
  v_detail jsonb := coalesce(p_detail, '{}'::jsonb);
  v_head text;
  v_puzzle integer;
  v_expected integer;
  v_rows integer := 0;
begin
  if u is null then raise exception 'Sign-in required'; end if;
  if p_game is null or p_game not in ('checkin', 'word', 'memory', 'number', 'wordle') then raise exception 'Unknown game'; end if;
  if pg_catalog.jsonb_typeof(v_detail) <> 'object' or pg_catalog.length(v_detail::text) > 2000 then raise exception 'Invalid detail'; end if;
  v_today := public.quest_game_day(pg_catalog.now(), public.quest_timezone(u));
  if p_game = 'wordle' then
    v_head := pg_catalog.split_part(pg_catalog.btrim(coalesce(v_detail->>'text', '')), E'\n', 1);
    if v_head !~ '^Wordle\s+[0-9][0-9,.]{0,6}\s+[1-6X]/6\*?\s*$' then raise exception 'Not a Wordle share'; end if;
    v_puzzle := pg_catalog.regexp_replace(pg_catalog.substring(v_head, '^Wordle\s+([0-9][0-9,.]{0,6})'), '[,.]', '', 'g')::integer;
    v_expected := (v_today - date '2021-06-19');
    if pg_catalog.abs(v_puzzle - v_expected) > 1 then raise exception 'Not today''s Wordle'; end if;
    v_detail := pg_catalog.jsonb_build_object('puzzle', v_puzzle, 'head', v_head);
  end if;
  v_xp := public._companion_daily_game_xp(p_game);
  insert into public.companion_daily_plays(owner_id, game_day, game, xp_awarded, detail)
  values (u, v_today, p_game, v_xp, v_detail)
  on conflict (owner_id, game_day, game) do nothing;
  get diagnostics v_rows = row_count;
  return public.companion_daily_status() || pg_catalog.jsonb_build_object('awarded', case when v_rows > 0 then v_xp else 0 end, 'already', v_rows = 0);
end
$$;
revoke all on function public.companion_daily_play(text, jsonb) from public, anon;
grant execute on function public.companion_daily_play(text, jsonb) to authenticated;

-- Add one owner-only term to lifetime_xp_total, keeping every term other branches added
-- (for example activity_awards). Idempotent; the rollback removes only this term.
do $patch$
declare
  v_def text := pg_catalog.pg_get_functiondef('public.lifetime_xp_total(uuid)'::regprocedure);
begin
  if pg_catalog.strpos(v_def, 'companion_daily_plays') = 0 then
    if pg_catalog.strpos(v_def, ')::bigint') = 0 then raise exception 'lifetime_xp_total shape changed; patch by hand'; end if;
    v_def := pg_catalog.regexp_replace(v_def, '\n(\s*)\)::bigint', E'\n    + coalesce((select sum(xp_awarded) from public.companion_daily_plays where owner_id = p_owner), 0)\n\\1)::bigint');
    execute v_def;
  end if;
end
$patch$;
revoke all on function public.lifetime_xp_total(uuid) from public, anon, authenticated;
