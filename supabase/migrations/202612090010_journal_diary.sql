-- TEST only. Private journal diary: saved entries, the quests each entry completed,
-- and the quests it assigned. Owner-only: no companion, partner, API-key or MCP path reads
-- these tables. Reverse with supabase/rollbacks/202612090010_journal_diary_down.sql.
--
-- Entries are written only through the RPCs below. Completion and assignment rows are
-- written only by the RPCs, so a client cannot forge a recap. Deleting an entry keeps its
-- completion/assignment rows (entry_id becomes null) because deleting never reverses XP.

create table public.journal_entries (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  game_day date not null,
  body text not null check (char_length(btrim(body)) between 1 and 4000),
  created_at timestamptz not null default pg_catalog.now(),
  edited_at timestamptz null
);
create index journal_entries_owner_day on public.journal_entries (owner_id, game_day desc, created_at);

create table public.journal_completions (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  entry_id uuid null references public.journal_entries(id) on delete set null,
  game_day date not null,
  quest_id uuid null references public.quests(id) on delete set null,
  quest_title text not null,
  due_date date not null,
  xp_awarded integer not null default 0 check (xp_awarded >= 0),
  created_at timestamptz not null default pg_catalog.now(),
  unique (owner_id, quest_id, due_date)
);
create index journal_completions_owner_day on public.journal_completions (owner_id, game_day desc);

create table public.journal_assignments (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  entry_id uuid null references public.journal_entries(id) on delete set null,
  game_day date not null,
  kind text not null check (kind in ('self', 'partner')),
  title text not null check (char_length(btrim(title)) between 1 and 120),
  quest_id uuid null references public.quests(id) on delete set null,
  companion_quest_id uuid null references public.companion_quests(id) on delete set null,
  due_on date null,
  created_at timestamptz not null default pg_catalog.now()
);
create index journal_assignments_owner_day on public.journal_assignments (owner_id, game_day desc);
create unique index journal_assignments_once on public.journal_assignments (entry_id, kind, lower(btrim(title))) where entry_id is not null;

alter table public.journal_entries enable row level security;
alter table public.journal_completions enable row level security;
alter table public.journal_assignments enable row level security;
create policy journal_entries_owner on public.journal_entries for select to authenticated using (owner_id = (select auth.uid()));
create policy journal_completions_owner on public.journal_completions for select to authenticated using (owner_id = (select auth.uid()));
create policy journal_assignments_owner on public.journal_assignments for select to authenticated using (owner_id = (select auth.uid()));
revoke all on public.journal_entries, public.journal_completions, public.journal_assignments from public, anon, authenticated, service_role;
grant select on public.journal_entries, public.journal_completions, public.journal_assignments to authenticated;

create function public.journal_entry_save(p_body text)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare u uuid := auth.uid(); v_body text := btrim(coalesce(p_body, '')); v_day date; e public.journal_entries%rowtype;
begin
  if u is null then raise exception 'Sign-in required'; end if;
  if char_length(v_body) not between 1 and 4000 then raise exception 'Invalid entry'; end if;
  v_day := public.quest_today();
  -- A double tap within a few seconds returns the entry already saved.
  select * into e from public.journal_entries
    where owner_id = u and body = v_body and created_at > pg_catalog.now() - interval '10 seconds'
    order by created_at desc limit 1;
  if not found then
    if (select count(*) from public.journal_entries where owner_id = u and game_day = v_day) >= 50 then
      raise exception 'Too many entries today';
    end if;
    insert into public.journal_entries(owner_id, game_day, body) values (u, v_day, v_body) returning * into e;
  end if;
  return jsonb_build_object('id', e.id, 'game_day', e.game_day, 'created_at', e.created_at);
end $$;

create function public.journal_entry_update(p_id uuid, p_body text)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare u uuid := auth.uid(); v_body text := btrim(coalesce(p_body, '')); e public.journal_entries%rowtype;
begin
  if u is null then raise exception 'Sign-in required'; end if;
  if char_length(v_body) not between 1 and 4000 then raise exception 'Invalid entry'; end if;
  update public.journal_entries set body = v_body, edited_at = pg_catalog.now()
    where id = p_id and owner_id = u returning * into e;
  if not found then raise exception 'Entry not found'; end if;
  return jsonb_build_object('id', e.id, 'edited_at', e.edited_at);
end $$;

-- Deleting an entry never reverses XP or the quests it completed or assigned.
create function public.journal_entry_delete(p_id uuid)
returns boolean language plpgsql security definer set search_path = ''
as $$
declare u uuid := auth.uid();
begin
  if u is null then raise exception 'Sign-in required'; end if;
  delete from public.journal_entries where id = p_id and owner_id = u;
  return found;
end $$;

-- Completes one quest through the existing journal completion RPC (same rules, XP once),
-- then records which entry did it. Only entries from the current game day can complete quests.
create function public.journal_entry_complete_quest(p_entry uuid, p_quest_id uuid, p_due_date date)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare u uuid := auth.uid(); e public.journal_entries%rowtype; v_today date; v_was text; v_title text; v_receipt jsonb; v_xp integer; v_recorded boolean := false;
begin
  if u is null then raise exception 'Sign-in required'; end if;
  v_today := public.quest_today();
  select * into e from public.journal_entries where id = p_entry and owner_id = u;
  if not found then raise exception 'Entry not found'; end if;
  if e.game_day <> v_today then raise exception 'Only today''s entries can complete quests'; end if;
  select status into v_was from public.quest_instances where quest_id = p_quest_id and owner_id = u and due_date = p_due_date;
  select title into v_title from public.quests where id = p_quest_id and owner_id = u;
  v_receipt := public.complete_journal_quest(p_quest_id, p_due_date);
  if v_was is distinct from 'completed' and (v_receipt->>'quest_completion_confirmed')::boolean is true then
    v_xp := greatest(coalesce((v_receipt->>'xp_awarded')::integer, 0), 0);
    insert into public.journal_completions(owner_id, entry_id, game_day, quest_id, quest_title, due_date, xp_awarded)
      values (u, e.id, v_today, p_quest_id, v_title, p_due_date, v_xp)
      on conflict (owner_id, quest_id, due_date) do nothing;
    v_recorded := found;
  end if;
  return v_receipt || jsonb_build_object('journal_recorded', v_recorded);
end $$;

-- Creates one quest for the owner from an entry, using the normal create_scheduled_quest rules.
create function public.journal_entry_assign_self(p_entry uuid, p_title text, p_domain text, p_date date)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare u uuid := auth.uid(); e public.journal_entries%rowtype; v_title text := btrim(coalesce(p_title, '')); v_id uuid; a public.journal_assignments%rowtype;
begin
  if u is null then raise exception 'Sign-in required'; end if;
  select * into e from public.journal_entries where id = p_entry and owner_id = u;
  if not found then raise exception 'Entry not found'; end if;
  if e.game_day <> public.quest_today() then raise exception 'Only today''s entries can assign quests'; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('journal-assign:' || e.id::text || ':self:' || lower(v_title), 0));
  select * into a from public.journal_assignments where entry_id = e.id and kind = 'self' and lower(btrim(title)) = lower(v_title);
  if found then return jsonb_build_object('quest_id', a.quest_id, 'idempotent', true); end if;
  v_id := public.create_scheduled_quest(v_title, p_domain, 'once', p_date, 'scheduled');
  insert into public.journal_assignments(owner_id, entry_id, game_day, kind, title, quest_id, due_on)
    values (u, e.id, e.game_day, 'self', v_title, v_id, p_date);
  return jsonb_build_object('quest_id', v_id, 'idempotent', false);
end $$;

-- Sends one quest to the bonded partner with the existing companion send path. The note never
-- carries diary text. Raises when there is no active bond.
create function public.journal_entry_assign_partner(p_entry uuid, p_title text, p_due date)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare u uuid := auth.uid(); e public.journal_entries%rowtype; v_title text := btrim(coalesce(p_title, '')); v_placed jsonb; a public.journal_assignments%rowtype;
begin
  if u is null then raise exception 'Sign-in required'; end if;
  select * into e from public.journal_entries where id = p_entry and owner_id = u;
  if not found then raise exception 'Entry not found'; end if;
  if e.game_day <> public.quest_today() then raise exception 'Only today''s entries can assign quests'; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('journal-assign:' || e.id::text || ':partner:' || lower(v_title), 0));
  select * into a from public.journal_assignments where entry_id = e.id and kind = 'partner' and lower(btrim(title)) = lower(v_title);
  if found then return jsonb_build_object('companion_quest_id', a.companion_quest_id, 'idempotent', true); end if;
  v_placed := public.companion_send_quest_v2(v_title, null, p_due, 'daily', null, null, null);
  insert into public.journal_assignments(owner_id, entry_id, game_day, kind, title, companion_quest_id, due_on)
    values (u, e.id, e.game_day, 'partner', v_title, nullif(v_placed->>'questId', '')::uuid, p_due);
  return jsonb_build_object('companion_quest_id', v_placed->>'questId', 'idempotent', false);
end $$;

-- Newest game days first. Runs as the caller, so RLS decides what is visible.
create function public.journal_diary(p_before date default null, p_limit integer default 14)
returns jsonb language plpgsql stable security invoker set search_path = ''
as $$
declare u uuid := auth.uid(); v_limit integer := least(greatest(coalesce(p_limit, 14), 1), 60); v_days date[]; v_more boolean; v_out jsonb;
begin
  if u is null then raise exception 'Sign-in required'; end if;
  select coalesce(array_agg(d order by d desc), '{}') into v_days from (
    select d from (
      select game_day d from public.journal_entries where owner_id = u
      union select game_day from public.journal_completions where owner_id = u
      union select game_day from public.journal_assignments where owner_id = u
    ) x where p_before is null or d < p_before order by d desc limit v_limit + 1) y;
  v_more := coalesce(array_length(v_days, 1), 0) > v_limit;
  if v_more then v_days := v_days[1:v_limit]; end if;
  select coalesce(jsonb_agg(jsonb_build_object(
    'day', d,
    'entries', coalesce((select jsonb_agg(jsonb_build_object('id', e.id, 'body', e.body, 'created_at', e.created_at, 'edited_at', e.edited_at) order by e.created_at)
        from public.journal_entries e where e.owner_id = u and e.game_day = d), '[]'::jsonb),
    'completions', coalesce((select jsonb_agg(jsonb_build_object('entry_id', c.entry_id, 'quest_title', c.quest_title, 'xp_awarded', c.xp_awarded) order by c.created_at)
        from public.journal_completions c where c.owner_id = u and c.game_day = d), '[]'::jsonb),
    'assignments', coalesce((select jsonb_agg(jsonb_build_object('entry_id', a.entry_id, 'kind', a.kind, 'title', a.title) order by a.created_at)
        from public.journal_assignments a where a.owner_id = u and a.game_day = d), '[]'::jsonb)
  ) order by d desc), '[]'::jsonb) into v_out from unnest(v_days) as t(d);
  return jsonb_build_object('today', public.quest_today(), 'days', v_out, 'has_more', v_more);
end $$;

revoke all on function public.journal_entry_save(text), public.journal_entry_update(uuid, text), public.journal_entry_delete(uuid),
  public.journal_entry_complete_quest(uuid, uuid, date), public.journal_entry_assign_self(uuid, text, text, date),
  public.journal_entry_assign_partner(uuid, text, date), public.journal_diary(date, integer) from public, anon;
grant execute on function public.journal_entry_save(text), public.journal_entry_update(uuid, text), public.journal_entry_delete(uuid),
  public.journal_entry_complete_quest(uuid, uuid, date), public.journal_entry_assign_self(uuid, text, text, date),
  public.journal_entry_assign_partner(uuid, text, date), public.journal_diary(date, integer) to authenticated;
