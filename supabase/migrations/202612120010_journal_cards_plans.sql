-- TEST first. Journal suggestion cards (one tap each, logged per game day so a follow-up entry never repeats a card)
-- and planned activities (dated plans, optionally shared with the bonded partner as a title only).
-- Additive. Reverse with supabase/rollbacks/202612120010_journal_cards_plans_down.sql.
-- Journal text never leaves journal_entries: cards store only a short title. Partner reads go through
-- plans_upcoming(), which returns title/date/time only.

create table if not exists public.journal_card_log (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  entry_id uuid null references public.journal_entries(id) on delete set null,
  game_day date not null,
  card_key text not null check (char_length(card_key) between 1 and 160),
  kind text not null check (kind in ('complete', 'done_new', 'credit', 'todo', 'send', 'plan')),
  action text not null check (action in ('confirmed', 'skipped')),
  title text not null check (char_length(btrim(title)) between 1 and 120),
  created_at timestamptz not null default pg_catalog.now(),
  unique (owner_id, game_day, card_key)
);
alter table public.journal_card_log enable row level security;
drop policy if exists journal_card_log_owner on public.journal_card_log;
create policy journal_card_log_owner on public.journal_card_log for select to authenticated using (owner_id = (select auth.uid()));
revoke all on public.journal_card_log from public, anon, authenticated;
grant select on public.journal_card_log to authenticated;

create table if not exists public.planned_activities (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  bond_id uuid null references public.companion_bonds(id) on delete set null,
  shared boolean not null default false,
  title text not null check (char_length(btrim(title)) between 1 and 80),
  plan_day date not null,
  plan_time time null,
  source text not null default 'paste' check (source in ('paste', 'journal')),
  created_at timestamptz not null default pg_catalog.now(),
  canceled_at timestamptz null,
  check (not shared or bond_id is not null)
);
create unique index if not exists planned_activities_once on public.planned_activities (owner_id, plan_day, lower(btrim(title))) where canceled_at is null;
create index if not exists planned_activities_bond_day on public.planned_activities (bond_id, plan_day) where shared and canceled_at is null;
alter table public.planned_activities enable row level security;
drop policy if exists planned_activities_owner on public.planned_activities;
create policy planned_activities_owner on public.planned_activities for select to authenticated using (owner_id = (select auth.uid()));
revoke all on public.planned_activities from public, anon, authenticated;
grant select on public.planned_activities to authenticated;

create table if not exists public.planned_activity_marks (
  plan_id uuid not null references public.planned_activities(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  status text not null check (status in ('done', 'skipped')),
  xp_awarded integer not null default 0 check (xp_awarded between 0 and 25),
  marked_at timestamptz not null default pg_catalog.now(),
  primary key (plan_id, user_id)
);
alter table public.planned_activity_marks enable row level security;
drop policy if exists planned_activity_marks_own on public.planned_activity_marks;
create policy planned_activity_marks_own on public.planned_activity_marks for select to authenticated using (user_id = (select auth.uid()));
revoke all on public.planned_activity_marks from public, anon, authenticated;
grant select on public.planned_activity_marks to authenticated;

-- Server copy of PLAN_CONFIG in lib/plans/config.ts (tests keep them in step).
create or replace function public._plans_config()
returns jsonb language sql immutable set search_path = '' as $$
  select pg_catalog.jsonb_build_object('xpDidIt', 5, 'maxAhead', 366, 'maxPerPaste', 30)
$$;
revoke all on function public._plans_config() from public, anon, authenticated;

create or replace function public._plans_active_bond(p_user uuid)
returns uuid language sql stable security definer set search_path = '' as $$
  select id from public.companion_bonds
  where status = 'active' and companion_id is not null and p_user in (inviter_id, companion_id)
  order by created_at desc limit 1
$$;
revoke all on function public._plans_active_bond(uuid) from public, anon, authenticated;

create or replace function public._plans_insert(p_user uuid, p_title text, p_day date, p_time time, p_shared boolean, p_source text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_title text := btrim(coalesce(p_title, '')); v_today date := public.quest_today(); v_bond uuid; v_id uuid;
begin
  if char_length(v_title) not between 1 and 80 then raise exception 'Invalid plan title'; end if;
  if p_day is null or p_day < v_today - 1 or p_day > v_today + (public._plans_config()->>'maxAhead')::integer then raise exception 'Plan date out of range'; end if;
  if coalesce(p_shared, false) then
    v_bond := public._plans_active_bond(p_user);
    if v_bond is null then raise exception 'Partner connection required'; end if;
  end if;
  select id into v_id from public.planned_activities
    where owner_id = p_user and plan_day = p_day and lower(btrim(title)) = lower(v_title) and canceled_at is null;
  if found then return pg_catalog.jsonb_build_object('id', v_id, 'already', true); end if;
  insert into public.planned_activities(owner_id, bond_id, shared, title, plan_day, plan_time, source)
    values (p_user, v_bond, coalesce(p_shared, false), v_title, p_day, p_time, p_source) returning id into v_id;
  return pg_catalog.jsonb_build_object('id', v_id, 'already', false);
end $$;
revoke all on function public._plans_insert(uuid, text, date, time, boolean, text) from public, anon, authenticated;

-- Saves a confirmed preview. Items: [{title, date, time|null, shared}]. Duplicates are skipped.
create or replace function public.plans_add(p_items jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare u uuid := auth.uid(); it jsonb; r jsonb; v_added integer := 0; v_already integer := 0;
begin
  if u is null then raise exception 'Sign-in required'; end if;
  if pg_catalog.jsonb_typeof(p_items) <> 'array' or pg_catalog.jsonb_array_length(p_items) not between 1 and (public._plans_config()->>'maxPerPaste')::integer then
    raise exception 'Invalid plans';
  end if;
  for it in select * from pg_catalog.jsonb_array_elements(p_items) loop
    r := public._plans_insert(u, it->>'title', (it->>'date')::date, nullif(it->>'time', '')::time, coalesce((it->>'shared')::boolean, false), 'paste');
    if (r->>'already')::boolean then v_already := v_already + 1; else v_added := v_added + 1; end if;
  end loop;
  return pg_catalog.jsonb_build_object('added', v_added, 'already', v_already);
end $$;
revoke all on function public.plans_add(jsonb) from public, anon;
grant execute on function public.plans_add(jsonb) to authenticated;

-- Own plans plus the partner's shared plans (title, date and time only), last 3 days through the next 120.
create or replace function public.plans_upcoming()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare u uuid := auth.uid(); v_today date; v_bond uuid;
begin
  if u is null then raise exception 'Sign-in required'; end if;
  v_today := public.quest_today();
  v_bond := public._plans_active_bond(u);
  return pg_catalog.jsonb_build_object('today', v_today, 'xpDidIt', (public._plans_config()->>'xpDidIt')::integer, 'plans', coalesce((
    select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
      'id', p.id, 'title', p.title, 'date', p.plan_day, 'time', pg_catalog.to_char(p.plan_time, 'HH24:MI'),
      'shared', p.shared, 'mine', p.owner_id = u, 'mark', m.status, 'xp', m.xp_awarded
    ) order by p.plan_day, p.plan_time nulls last, p.created_at)
    from public.planned_activities p
    left join public.planned_activity_marks m on m.plan_id = p.id and m.user_id = u
    where p.canceled_at is null
      and (p.owner_id = u or (p.shared and v_bond is not null and p.bond_id = v_bond))
      and p.plan_day between v_today - 3 and v_today + 120
      and (m.status is null or p.plan_day >= v_today)
  ), '[]'::jsonb));
end $$;
revoke all on function public.plans_upcoming() from public, anon;
grant execute on function public.plans_upcoming() to authenticated;

-- "Did it" (+xpDidIt once per plan per person, never negative) or "Skipped". Only on or after the plan's game day.
create or replace function public.plan_mark(p_plan uuid, p_status text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare u uuid := auth.uid(); p public.planned_activities%rowtype; v_xp integer := 0; v_prev public.planned_activity_marks%rowtype;
begin
  if u is null then raise exception 'Sign-in required'; end if;
  if p_status not in ('done', 'skipped') then raise exception 'Invalid status'; end if;
  select * into p from public.planned_activities where id = p_plan and canceled_at is null
    and (owner_id = u or (shared and bond_id is not null and bond_id = public._plans_active_bond(u)));
  if not found then raise exception 'Plan not found'; end if;
  if p.plan_day > public.quest_today() then raise exception 'Plan has not happened yet'; end if;
  select * into v_prev from public.planned_activity_marks where plan_id = p.id and user_id = u;
  if found then return pg_catalog.jsonb_build_object('status', v_prev.status, 'xpAwarded', 0, 'already', true); end if;
  if p_status = 'done' then v_xp := greatest((public._plans_config()->>'xpDidIt')::integer, 0); end if;
  insert into public.planned_activity_marks(plan_id, user_id, status, xp_awarded) values (p.id, u, p_status, v_xp)
    on conflict (plan_id, user_id) do nothing;
  if not found then return pg_catalog.jsonb_build_object('status', p_status, 'xpAwarded', 0, 'already', true); end if;
  return pg_catalog.jsonb_build_object('status', p_status, 'xpAwarded', v_xp, 'already', false);
end $$;
revoke all on function public.plan_mark(uuid, text) from public, anon;
grant execute on function public.plan_mark(uuid, text) to authenticated;

create or replace function public.plan_cancel(p_plan uuid)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Sign-in required'; end if;
  update public.planned_activities set canceled_at = pg_catalog.now()
    where id = p_plan and owner_id = auth.uid() and canceled_at is null
      and not exists (select 1 from public.planned_activity_marks m where m.plan_id = p_plan);
  return found;
end $$;
revoke all on function public.plan_cancel(uuid) from public, anon;
grant execute on function public.plan_cancel(uuid) to authenticated;

-- Card keys already confirmed or skipped today, so a follow-up entry adds only new cards.
create or replace function public.journal_cards_today()
returns jsonb language sql stable security invoker set search_path = '' as $$
  select coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('key', card_key, 'kind', kind, 'action', action, 'title', title, 'entry_id', entry_id) order by created_at), '[]'::jsonb)
  from public.journal_card_log where owner_id = (select auth.uid()) and game_day = public.quest_today()
$$;
revoke all on function public.journal_cards_today() from public, anon;
grant execute on function public.journal_cards_today() to authenticated;

-- One tap on one card. Reuses the existing journal, give-credit and send-quest RPCs, so their rules and
-- limits apply unchanged. Idempotent per owner, game day and card key.
create or replace function public.journal_card_apply(p_entry uuid, p_card jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  u uuid := auth.uid(); e public.journal_entries%rowtype; v_today date := public.quest_today();
  v_key text := btrim(coalesce(p_card->>'key', '')); v_kind text := p_card->>'kind'; v_action text := coalesce(p_card->>'action', 'confirmed');
  v_title text := btrim(coalesce(p_card->>'title', '')); v_domain text := coalesce(p_card->>'domain', 'personal_growth');
  v_both boolean := coalesce((p_card->>'both')::boolean, false); v_prev public.journal_card_log%rowtype;
  r jsonb := '{}'::jsonb; v_quest uuid; v_xp integer := 0;
begin
  if u is null then raise exception 'Sign-in required'; end if;
  select * into e from public.journal_entries where id = p_entry and owner_id = u;
  if not found then raise exception 'Entry not found'; end if;
  if e.game_day <> v_today then raise exception 'Only today''s entries can use cards'; end if;
  if char_length(v_key) not between 1 and 160 or char_length(v_title) not between 1 and 120 then raise exception 'Invalid card'; end if;
  if v_kind not in ('complete', 'done_new', 'credit', 'todo', 'send', 'plan') or v_action not in ('confirmed', 'skipped') then raise exception 'Invalid card'; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('journal-card:' || u::text || ':' || v_today::text || ':' || v_key, 0));
  select * into v_prev from public.journal_card_log where owner_id = u and game_day = v_today and card_key = v_key;
  if found then return pg_catalog.jsonb_build_object('already', true, 'action', v_prev.action, 'xpAwarded', 0); end if;

  if v_action = 'confirmed' then
    if v_kind = 'complete' then
      r := public.journal_entry_complete_quest(e.id, (p_card->>'questId')::uuid, (p_card->>'dueDate')::date);
      if (r->>'quest_completion_confirmed')::boolean is not true then raise exception 'Quest could not be completed'; end if;
      v_xp := greatest(coalesce((r->>'xp_awarded')::integer, 0), 0);
    elsif v_kind = 'done_new' then
      v_quest := (public.journal_entry_assign_self(e.id, v_title, v_domain, v_today)->>'quest_id')::uuid;
      r := public.journal_entry_complete_quest(e.id, v_quest, v_today);
      if (r->>'quest_completion_confirmed')::boolean is not true then raise exception 'Quest could not be completed'; end if;
      v_xp := greatest(coalesce((r->>'xp_awarded')::integer, 0), 0);
    elsif v_kind = 'todo' then
      r := public.journal_entry_assign_self(e.id, v_title, v_domain, v_today);
      if v_both then r := r || pg_catalog.jsonb_build_object('partner', public.journal_entry_assign_partner(e.id, v_title, v_today)); end if;
    elsif v_kind = 'send' then
      r := public.journal_entry_assign_partner(e.id, v_title, v_today);
    elsif v_kind = 'credit' then
      -- Existing give-credit flow: +3 XP to the partner only, 3 per game day, only the partner can undo.
      r := public.companion_give_credit(pg_catalog.md5('journal-credit:' || u::text || ':' || v_today::text || ':' || v_key)::uuid, left(v_title, 80));
    elsif v_kind = 'plan' then
      r := public._plans_insert(u, left(v_title, 80), (p_card->>'date')::date, nullif(p_card->>'time', '')::time, v_both, 'journal');
    end if;
  end if;
  insert into public.journal_card_log(owner_id, entry_id, game_day, card_key, kind, action, title)
    values (u, e.id, v_today, v_key, v_kind, v_action, left(v_title, 120));
  return r || pg_catalog.jsonb_build_object('already', false, 'action', v_action, 'xpAwarded', v_xp);
end $$;
revoke all on function public.journal_card_apply(uuid, jsonb) from public, anon;
grant execute on function public.journal_card_apply(uuid, jsonb) to authenticated;

-- Add one owner-only term to lifetime_xp_total, keeping every term other branches added. Idempotent.
do $patch$
declare v_def text := pg_catalog.pg_get_functiondef('public.lifetime_xp_total(uuid)'::regprocedure);
begin
  if pg_catalog.strpos(v_def, 'planned_activity_marks') = 0 then
    if pg_catalog.strpos(v_def, ')::bigint') = 0 then raise exception 'lifetime_xp_total shape changed; patch by hand'; end if;
    v_def := pg_catalog.regexp_replace(v_def, '\n(\s*)\)::bigint', E'\n    + coalesce((select sum(xp_awarded) from public.planned_activity_marks where user_id = p_owner), 0)\n\\1)::bigint');
    execute v_def;
  end if;
end
$patch$;
revoke all on function public.lifetime_xp_total(uuid) from public, anon, authenticated;
