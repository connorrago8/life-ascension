-- Golf mode: rounds, hole-by-hole stats, scorecard photo drafts. TEST first: njqwwimzrsunheehnnnt.
-- Do not apply to production without Connor's approval.
--
-- Additive only: one private config row, two owner-read tables, four RPCs, one private Storage bucket.
-- Owner only: every row and file belongs to one person. Companion (Izzy) sessions are refused by the RPCs and
-- the Storage insert policy, and RLS means nobody can read another person's rounds or photos.
-- XP: logging a round pays once per round (round_xp, plus detail_bonus_xp for hole-by-hole). Re-saving or
-- editing never pays again. No XP is ever taken away. Paid rounds per game day are capped (max_paid_rounds_per_day).
-- XP goes through the normal quests -> quest_instances -> xp_ledger path, so lifetime XP and levels pick it up.
-- Game day is public.quest_today() (5 AM America/Chicago boundary).
-- Reverse with supabase/rollbacks/202612110080_golf_mode_down.sql.

create schema if not exists private;

create table private.golf_config (
  id boolean primary key default true check (id),
  round_xp integer not null default 10 check (round_xp between 0 and 100),
  detail_bonus_xp integer not null default 5 check (detail_bonus_xp between 0 and 100),
  max_paid_rounds_per_day integer not null default 3 check (max_paid_rounds_per_day between 0 and 20),
  max_open_drafts integer not null default 20 check (max_open_drafts between 1 and 100),
  updated_at timestamptz not null default pg_catalog.now()
);
insert into private.golf_config default values;
alter table private.golf_config enable row level security;
revoke all on private.golf_config from public, anon, authenticated, service_role;
comment on table private.golf_config is
  'Tunable golf XP. round_xp per logged round, detail_bonus_xp when hole-by-hole, cap per game day. Never negative.';

create table public.golf_rounds (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  status text not null default 'saved' check (status in ('draft', 'saved')),
  source text not null default 'manual' check (source in ('manual', 'photo')),
  entry_mode text not null default 'holes' check (entry_mode in ('holes', 'total')),
  played_on date,
  course_name text check (course_name is null or char_length(btrim(course_name)) between 1 and 120),
  tees text check (tees is null or char_length(btrim(tees)) between 1 and 40),
  course_rating numeric(4,1) check (course_rating is null or course_rating between 25 and 85),
  slope integer check (slope is null or slope between 55 and 155),
  holes smallint not null default 18 check (holes in (9, 18)),
  total_score integer check (total_score is null or total_score between 9 and 250),
  photo_path text unique check (photo_path is null or photo_path ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}\.(jpg|png|webp)$'),
  draft jsonb check (draft is null or (pg_catalog.jsonb_typeof(draft) = 'object' and pg_catalog.pg_column_size(draft) <= 20000)),
  xp_awarded integer not null default 0 check (xp_awarded >= 0),
  xp_game_day date,
  quest_instance_id uuid,
  created_at timestamptz not null default pg_catalog.now(),
  updated_at timestamptz not null default pg_catalog.now(),
  unique (id, owner_id),
  constraint golf_rounds_saved_complete check (
    status = 'draft' or (played_on is not null and course_name is not null and total_score is not null))
);
create index golf_rounds_owner_played on public.golf_rounds (owner_id, played_on desc);
alter table public.golf_rounds enable row level security;
alter table public.golf_rounds force row level security;
revoke all on public.golf_rounds from public, anon, authenticated;
grant select on public.golf_rounds to authenticated;
create policy golf_rounds_owner_read on public.golf_rounds
  for select to authenticated using ((select auth.uid()) = owner_id);
comment on table public.golf_rounds is
  'Golf rounds and scorecard-photo drafts. Owner only. Writes go through golf_* RPCs.';

create table public.golf_holes (
  round_id uuid not null,
  owner_id uuid not null,
  hole_no smallint not null check (hole_no between 1 and 18),
  par smallint not null check (par between 3 and 6),
  strokes smallint not null check (strokes between 1 and 20),
  fairway_hit boolean,
  gir boolean,
  putts smallint check (putts is null or putts between 0 and 10),
  penalties smallint not null default 0 check (penalties between 0 and 10),
  primary key (round_id, hole_no),
  foreign key (round_id, owner_id) references public.golf_rounds (id, owner_id) on delete cascade,
  constraint golf_holes_fairway_par check (par > 3 or fairway_hit is null),
  constraint golf_holes_putts_fit check (putts is null or putts <= strokes)
);
create index golf_holes_owner on public.golf_holes (owner_id);
alter table public.golf_holes enable row level security;
alter table public.golf_holes force row level security;
revoke all on public.golf_holes from public, anon, authenticated;
grant select on public.golf_holes to authenticated;
create policy golf_holes_owner_read on public.golf_holes
  for select to authenticated using ((select auth.uid()) = owner_id);

create function public.golf_save_round(p_round jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_owner uuid := auth.uid();
  v_cfg private.golf_config%rowtype;
  v_today date;
  v_id uuid;
  v_existing public.golf_rounds%rowtype;
  v_found boolean := false;
  v_holes integer;
  v_mode text;
  v_played date;
  v_course text;
  v_tees text;
  v_rating numeric;
  v_slope integer;
  v_total integer;
  v_h record;
  v_count integer := 0;
  v_paid_today integer;
  v_xp integer := 0;
  v_quest uuid;
  v_instance uuid;
  v_ledger uuid;
  v_awarded integer := 0;
begin
  if v_owner is null then raise exception 'Sign-in required' using errcode = '28000'; end if;
  if public.finance_caller_is_companion() then
    raise exception 'Golf mode is owner-only' using errcode = '42501';
  end if;
  if p_round is null or pg_catalog.jsonb_typeof(p_round) <> 'object' then
    raise exception 'Invalid round' using errcode = '22023';
  end if;
  select * into v_cfg from private.golf_config where id;
  v_today := public.quest_today();

  v_holes := coalesce((p_round->>'holes')::integer, 18);
  if v_holes not in (9, 18) then raise exception 'Choose 9 or 18 holes' using errcode = '22023'; end if;
  v_mode := coalesce(p_round->>'entry_mode', 'holes');
  if v_mode not in ('holes', 'total') then raise exception 'Invalid entry mode' using errcode = '22023'; end if;
  v_played := nullif(p_round->>'played_on', '')::date;
  if v_played is null or v_played > v_today or v_played < date '2000-01-01' then
    raise exception 'Choose the date you played (not in the future)' using errcode = '22023';
  end if;
  v_course := pg_catalog.btrim(coalesce(p_round->>'course_name', ''));
  if pg_catalog.char_length(v_course) not between 1 and 120 then
    raise exception 'Enter a course name' using errcode = '22023';
  end if;
  v_tees := nullif(pg_catalog.btrim(coalesce(p_round->>'tees', '')), '');
  if v_tees is not null and pg_catalog.char_length(v_tees) > 40 then
    raise exception 'Tees name is too long' using errcode = '22023';
  end if;
  v_rating := nullif(p_round->>'course_rating', '')::numeric;
  if v_rating is not null and v_rating not between 25 and 85 then
    raise exception 'Course rating should be between 25 and 85' using errcode = '22023';
  end if;
  v_slope := nullif(p_round->>'slope', '')::integer;
  if v_slope is not null and v_slope not between 55 and 155 then
    raise exception 'Slope should be between 55 and 155' using errcode = '22023';
  end if;

  if v_mode = 'holes' then
    if pg_catalog.jsonb_typeof(p_round->'hole_scores') <> 'array'
      or pg_catalog.jsonb_array_length(p_round->'hole_scores') <> v_holes then
      raise exception 'Enter every hole' using errcode = '22023';
    end if;
    v_total := 0;
    for v_h in
      select o::integer as n, (e->>'par')::integer as par, (e->>'strokes')::integer as strokes,
        (e->>'fairway_hit')::boolean as fir, (e->>'gir')::boolean as gir,
        nullif(e->>'putts', '')::integer as putts, coalesce(nullif(e->>'penalties', '')::integer, 0) as pen
      from pg_catalog.jsonb_array_elements(p_round->'hole_scores') with ordinality as t(e, o)
    loop
      if v_h.par is null or v_h.par not between 3 and 6 then
        raise exception 'Hole %: par must be 3 to 6', v_h.n using errcode = '22023'; end if;
      if v_h.strokes is null or v_h.strokes not between 1 and 20 then
        raise exception 'Hole %: enter a score from 1 to 20', v_h.n using errcode = '22023'; end if;
      if v_h.par = 3 and v_h.fir is not null then
        raise exception 'Hole %: fairways are only tracked on par 4s and 5s', v_h.n using errcode = '22023'; end if;
      if v_h.putts is not null and (v_h.putts not between 0 and 10 or v_h.putts > v_h.strokes) then
        raise exception 'Hole %: putts must fit inside the score', v_h.n using errcode = '22023'; end if;
      if v_h.pen not between 0 and 10 then
        raise exception 'Hole %: penalties must be 0 to 10', v_h.n using errcode = '22023'; end if;
      v_total := v_total + v_h.strokes;
    end loop;
  else
    v_total := nullif(p_round->>'total_score', '')::integer;
    if v_total is null or (v_holes = 9 and v_total not between 18 and 150) or (v_holes = 18 and v_total not between 36 and 250) then
      raise exception 'Enter a total score that fits % holes', v_holes using errcode = '22023';
    end if;
  end if;

  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('golf-round:' || v_owner::text, 0));
  v_id := nullif(p_round->>'id', '')::uuid;
  if v_id is not null then
    select * into v_existing from public.golf_rounds where id = v_id and owner_id = v_owner for update;
    v_found := found;
    if not v_found then raise exception 'Round not found' using errcode = '22023'; end if;
    update public.golf_rounds set status = 'saved', entry_mode = v_mode, played_on = v_played, course_name = v_course,
      tees = v_tees, course_rating = v_rating, slope = v_slope, holes = v_holes, total_score = v_total,
      draft = null, updated_at = pg_catalog.now()
    where id = v_id;
  else
    insert into public.golf_rounds (owner_id, status, source, entry_mode, played_on, course_name, tees, course_rating, slope, holes, total_score)
    values (v_owner, 'saved', 'manual', v_mode, v_played, v_course, v_tees, v_rating, v_slope, v_holes, v_total)
    returning id into v_id;
  end if;

  delete from public.golf_holes where round_id = v_id and owner_id = v_owner;
  if v_mode = 'holes' then
    insert into public.golf_holes (round_id, owner_id, hole_no, par, strokes, fairway_hit, gir, putts, penalties)
    select v_id, v_owner, o::integer, (e->>'par')::integer, (e->>'strokes')::integer,
      (e->>'fairway_hit')::boolean, (e->>'gir')::boolean, nullif(e->>'putts', '')::integer,
      coalesce(nullif(e->>'penalties', '')::integer, 0)
    from pg_catalog.jsonb_array_elements(p_round->'hole_scores') with ordinality as t(e, o);
  end if;

  -- Pay once per round. Edits and re-saves never pay again.
  if not v_found or v_existing.xp_awarded = 0 then
    select count(*) into v_paid_today from public.golf_rounds
      where owner_id = v_owner and xp_game_day = v_today and xp_awarded > 0;
    if v_paid_today < v_cfg.max_paid_rounds_per_day then
      v_xp := v_cfg.round_xp + case when v_mode = 'holes' then v_cfg.detail_bonus_xp else 0 end;
    end if;
    if v_xp > 0 then
      insert into public.quests (owner_id, title, domain, cadence, scheduled_for, quest_type, description)
      values (v_owner, 'Golf round logged', 'physical_health', 'once', v_today, 'scheduled',
        pg_catalog.left('Logged a round at ' || v_course, 200))
      returning id into v_quest;
      insert into public.quest_instances (owner_id, quest_id, due_date, status, completed_at)
      values (v_owner, v_quest, v_today, 'completed', pg_catalog.now()) returning id into v_instance;
      insert into public.xp_ledger (owner_id, instance_id, amount, base_amount, streak_fire, first_of_day)
      values (v_owner, v_instance, v_xp, v_xp, 0, true) on conflict (instance_id) do nothing returning id into v_ledger;
      if v_ledger is not null then
        insert into public.quest_events (owner_id, instance_id, event_type) values (v_owner, v_instance, 'completed');
        v_awarded := v_xp;
        update public.golf_rounds set xp_awarded = v_awarded, xp_game_day = v_today, quest_instance_id = v_instance
        where id = v_id;
      end if;
    end if;
  end if;

  return pg_catalog.jsonb_build_object('ok', true, 'id', v_id, 'total_score', v_total, 'xp_awarded', v_awarded,
    'already', v_found and v_existing.xp_awarded > 0,
    'capped', (not v_found or v_existing.xp_awarded = 0) and v_awarded = 0);
exception
  when invalid_text_representation or invalid_datetime_format or datetime_field_overflow or numeric_value_out_of_range then
    raise exception 'Some round details are not valid numbers or dates' using errcode = '22023';
end $$;
revoke all on function public.golf_save_round(jsonb) from public, anon;
grant execute on function public.golf_save_round(jsonb) to authenticated;

create function public.golf_create_draft(p_photo_path text, p_draft jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_owner uuid := auth.uid();
  v_cfg private.golf_config%rowtype;
  v_open integer;
  v_holes integer;
  v_id uuid;
begin
  if v_owner is null then raise exception 'Sign-in required' using errcode = '28000'; end if;
  if public.finance_caller_is_companion() then
    raise exception 'Golf mode is owner-only' using errcode = '42501';
  end if;
  if p_photo_path is null or p_photo_path !~ '^[0-9a-f-]{36}/[0-9a-f-]{36}\.(jpg|png|webp)$'
    or pg_catalog.split_part(p_photo_path, '/', 1) <> v_owner::text then
    raise exception 'Invalid scorecard photo' using errcode = '22023';
  end if;
  if p_draft is null or pg_catalog.jsonb_typeof(p_draft) <> 'object' or pg_catalog.pg_column_size(p_draft) > 20000 then
    raise exception 'Invalid scorecard draft' using errcode = '22023';
  end if;
  select * into v_cfg from private.golf_config where id;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('golf-round:' || v_owner::text, 0));
  select count(*) into v_open from public.golf_rounds where owner_id = v_owner and status = 'draft';
  if v_open >= v_cfg.max_open_drafts then
    raise exception 'Too many unfinished scorecards. Save or discard one first.' using errcode = '22023';
  end if;
  v_holes := case when p_draft->>'holes' = '9' then 9 else 18 end;
  insert into public.golf_rounds (owner_id, status, source, entry_mode, holes, photo_path, draft)
  values (v_owner, 'draft', 'photo', 'holes', v_holes, p_photo_path, p_draft)
  returning id into v_id;
  return v_id;
end $$;
revoke all on function public.golf_create_draft(text, jsonb) from public, anon;
grant execute on function public.golf_create_draft(text, jsonb) to authenticated;

-- Discard an unsaved draft. Returns its photo path so the server can remove the file. Saved rounds are kept.
create function public.golf_discard_draft(p_id uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare v_owner uuid := auth.uid(); v_path text;
begin
  if v_owner is null then raise exception 'Sign-in required' using errcode = '28000'; end if;
  delete from public.golf_rounds where id = p_id and owner_id = v_owner and status = 'draft'
    returning photo_path into v_path;
  return v_path;
end $$;
revoke all on function public.golf_discard_draft(uuid) from public, anon;
grant execute on function public.golf_discard_draft(uuid) to authenticated;

-- Read-only view of the tunable XP so the app can show it without a deploy.
create function public.golf_xp_config() returns jsonb
language sql stable security definer set search_path = '' as $$
  select pg_catalog.jsonb_build_object('round_xp', c.round_xp, 'detail_bonus_xp', c.detail_bonus_xp,
    'max_paid_rounds_per_day', c.max_paid_rounds_per_day)
  from private.golf_config c where c.id and auth.uid() is not null
$$;
revoke all on function public.golf_xp_config() from public, anon;
grant execute on function public.golf_xp_config() to authenticated;

-- Private scorecard bucket. Files live under <owner id>/. Skipped where this database has no Storage schema.
do $bucket$
begin
  if to_regclass('storage.buckets') is null then return; end if;
  insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
  values ('golf-scorecards', 'golf-scorecards', false, 10485760, array['image/jpeg','image/png','image/webp']::text[])
  on conflict (id) do update
    set public = false, file_size_limit = 10485760, allowed_mime_types = array['image/jpeg','image/png','image/webp']::text[];
  execute $policy$
    create policy golf_scorecards_owner_read on storage.objects for select to authenticated
    using (bucket_id = 'golf-scorecards' and (storage.foldername(name))[1] = (select auth.uid())::text)
  $policy$;
  execute $policy$
    create policy golf_scorecards_owner_insert on storage.objects for insert to authenticated
    with check (
      bucket_id = 'golf-scorecards'
      and (storage.foldername(name))[1] = (select auth.uid())::text
      and name ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}\.(jpg|png|webp)$'
      and not public.finance_caller_is_companion()
    )
  $policy$;
  execute $policy$
    create policy golf_scorecards_owner_delete on storage.objects for delete to authenticated
    using (bucket_id = 'golf-scorecards' and (storage.foldername(name))[1] = (select auth.uid())::text)
  $policy$;
end
$bucket$;

notify pgrst, 'reload schema';
