-- Specialist loop v1 (Founder Vision v3.1). Additive and reversible.
-- TEST project only: njqwwimzrsunheehnnnt. Do not apply to production.
--
-- Observe -> Assign -> Complete -> Evaluate -> Adapt for two specialists:
--   companionship (Izzy assigns Connor a quest; reuses companion_send_quest and
--   companion_complete_quest) and finance (calendar-driven payday check).
-- Locked rules stay hardcoded and untouched: 5 AM America/Chicago game day
-- (quest_game_day), once-only completions (xp_ledger unique per instance), locked XP
-- (set_quest_instance_status_v2), no skip penalty. Nothing here awards XP on creation.
-- Privacy: only allowlisted codes and short template text. No free text from journals,
-- no amounts, no account names, no health notes, no patient or staff data.
-- Reverse with supabase/rollbacks/202611280100_specialist_loop_down.sql.

create or replace function public._st_text_ok(p text)
returns boolean language sql immutable set search_path = ''
as $$ select p is not null and p !~ '[$]' and p !~ '[0-9]{4,}' $$;
revoke all on function public._st_text_ok(text) from public, anon, authenticated;

-- Explicit per-specialist authorization. Absent row = not authorized.
create table public.specialist_authorizations (
  owner_id uuid not null references auth.users(id) on delete cascade,
  specialist_id text not null check (specialist_id in ('companionship', 'health', 'finance', 'pharmacy')),
  enabled boolean not null default false,
  max_active smallint not null default 3 check (max_active between 1 and 5),
  updated_at timestamptz not null default pg_catalog.now(),
  primary key (owner_id, specialist_id)
);

create table public.specialist_habit_state (
  owner_id uuid not null references auth.users(id) on delete cascade,
  specialist_id text not null check (specialist_id in ('companionship', 'health', 'finance', 'pharmacy')),
  habit_key text not null check (habit_key in ('izzy_assigned', 'payday_check')),
  stage text not null default 'awareness'
    check (stage in ('awareness','foundation','building','consistency','independence','mastery','maintenance')),
  consecutive_completed integer not null default 0 check (consecutive_completed >= 0),
  suggested_size text not null default 'normal' check (suggested_size in ('normal', 'small')),
  reminder_level text not null default 'full' check (reminder_level in ('full', 'light', 'none')),
  rule_version integer not null default 1,
  last_evaluated_at timestamptz,
  primary key (owner_id, specialist_id, habit_key)
);

-- The purpose contract for every generated quest. Codes only; copy is rendered by the app.
create table public.quest_purpose (
  instance_id uuid primary key references public.quest_instances(id) on delete cascade,
  owner_id uuid not null references auth.users(id) on delete cascade,
  quest_id uuid not null,
  specialist_id text not null check (specialist_id in ('companionship', 'health', 'finance', 'pharmacy')),
  habit_key text not null check (habit_key in ('izzy_assigned', 'payday_check')),
  assigned_by_code text not null check (assigned_by_code in ('companion', 'finance_director', 'health_director', 'pharmacy_director')),
  assigned_by_user uuid references auth.users(id) on delete set null,
  supports_code text not null check (supports_code in
    ('shared_time', 'home_together', 'recharge', 'payday_review', 'sleep_base', 'shift_handoff', 'general')),
  why_code text not null check (why_code in
    ('partner_request', 'weekly_rhythm', 'building_habit', 'recovery_small_step', 'payday_today')),
  stage text not null check (stage in ('awareness','foundation','building','consistency','independence','mastery','maintenance')),
  completion_methods text[] not null check (
    cardinality(completion_methods) > 0
    and completion_methods <@ array['self_reported', 'assigner_confirmed', 'verified', 'manual']::text[]),
  priority smallint not null default 2 check (priority between 1 and 3),
  rule_id text not null check (rule_id in ('companion.assigned.v1', 'finance.payday_check.v1')),
  rule_version integer not null default 1,
  source_ref uuid,
  game_day date not null,
  state text not null default 'active' check (state in ('active', 'completed', 'retired', 'replaced')),
  retired_reason text check (retired_reason in ('replaced_by_higher_priority', 'owner_override', 'expired_unfinished')),
  assigner_confirmed_at timestamptz,
  created_at timestamptz not null default pg_catalog.now()
);
create unique index quest_purpose_rule_day
  on public.quest_purpose (owner_id, rule_id, game_day, (coalesce(source_ref, '00000000-0000-0000-0000-000000000000'::uuid)));
create index quest_purpose_owner_state on public.quest_purpose (owner_id, specialist_id, state, created_at desc);

-- Persistent, editable specialist memory. Verified facts are separate from interpretations.
create table public.specialist_memory (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  specialist_id text not null check (specialist_id in ('companionship', 'health', 'finance', 'pharmacy')),
  key text not null check (key ~ '^[a-z][a-z_]{1,39}$'),
  kind text not null check (kind in ('preference', 'routine', 'strategy', 'habit', 'context')),
  epistemic_status text not null check (epistemic_status in ('verified', 'self_reported', 'interpretation', 'unknown')),
  source_type text not null check (source_type in ('derived', 'manual', 'journal', 'calendar')),
  confidence text not null default 'medium' check (confidence in ('high', 'medium', 'low')),
  body text not null check (char_length(body) between 1 and 200 and public._st_text_ok(body)),
  status text not null default 'active' check (status in ('active', 'retracted')),
  user_edited boolean not null default false,
  revision integer not null default 1,
  created_at timestamptz not null default pg_catalog.now(),
  updated_at timestamptz not null default pg_catalog.now(),
  unique (owner_id, specialist_id, key)
);

-- Evidence for each completion. Only verified, self_reported and assigner_confirmed complete.
create table public.quest_completion_evidence (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  instance_id uuid not null references public.quest_instances(id) on delete cascade,
  evidence_status text not null check (evidence_status in ('verified', 'self_reported', 'assigner_confirmed')),
  method text not null check (method in ('journal', 'manual', 'assigner', 'sensor')),
  request_id uuid not null,
  superseded_at timestamptz,
  created_at timestamptz not null default pg_catalog.now(),
  unique (owner_id, request_id)
);
create unique index quest_completion_evidence_one_live
  on public.quest_completion_evidence (instance_id) where superseded_at is null;

-- Append-only, transparent correction journal. Never deletes or edits history.
create table public.quest_xp_corrections (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  instance_id uuid not null references public.quest_instances(id) on delete cascade,
  original_ledger_id uuid,
  kind text not null check (kind in ('reversal', 'restoration')),
  signed_delta integer not null check (signed_delta between -1000000 and 1000000),
  reason_code text not null check (reason_code in ('marked_in_error', 'duplicate_report', 'wrong_day', 'recompleted')),
  request_id uuid not null,
  actor uuid not null,
  rule_version integer not null default 1,
  created_at timestamptz not null default pg_catalog.now(),
  unique (owner_id, request_id),
  check ((kind = 'reversal' and signed_delta <= 0) or (kind = 'restoration' and signed_delta >= 0))
);
create index quest_xp_corrections_instance on public.quest_xp_corrections (instance_id, created_at);

create or replace function public._st_block_update()
returns trigger language plpgsql set search_path = ''
as $$ begin raise exception 'Correction entries are append-only'; end $$;
revoke all on function public._st_block_update() from public, anon, authenticated;
create trigger quest_xp_corrections_no_update
  before update on public.quest_xp_corrections
  for each row execute function public._st_block_update();

create table public.specialist_evaluations (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  specialist_id text not null,
  habit_key text not null,
  evidence_through timestamptz not null,
  resolved_count integer not null,
  completed_count integer not null,
  outcome text not null check (outcome in ('insufficient', 'holding', 'advance', 'simplify')),
  stage_before text not null,
  stage_after text not null,
  adaptation_code text not null check (adaptation_code in ('none', 'smaller_next_step', 'fewer_reminders')),
  rule_version integer not null default 1,
  created_at timestamptz not null default pg_catalog.now(),
  unique (owner_id, specialist_id, habit_key, evidence_through)
);

alter table public.specialist_authorizations enable row level security;
alter table public.specialist_habit_state enable row level security;
alter table public.quest_purpose enable row level security;
alter table public.specialist_memory enable row level security;
alter table public.quest_completion_evidence enable row level security;
alter table public.quest_xp_corrections enable row level security;
alter table public.specialist_evaluations enable row level security;
alter table public.specialist_authorizations force row level security;
alter table public.specialist_habit_state force row level security;
alter table public.quest_purpose force row level security;
alter table public.specialist_memory force row level security;
alter table public.quest_completion_evidence force row level security;
alter table public.quest_xp_corrections force row level security;
alter table public.specialist_evaluations force row level security;

revoke all on public.specialist_authorizations, public.specialist_habit_state, public.quest_purpose,
  public.specialist_memory, public.quest_completion_evidence, public.quest_xp_corrections,
  public.specialist_evaluations from public, anon, authenticated;
grant select on public.specialist_authorizations, public.specialist_habit_state, public.quest_purpose,
  public.specialist_memory, public.quest_completion_evidence, public.quest_xp_corrections,
  public.specialist_evaluations to authenticated;

create policy specialist_authorizations_owner_read on public.specialist_authorizations
  for select to authenticated using ((select auth.uid()) = owner_id);
create policy specialist_habit_state_owner_read on public.specialist_habit_state
  for select to authenticated using ((select auth.uid()) = owner_id);
create policy quest_purpose_owner_read on public.quest_purpose
  for select to authenticated using ((select auth.uid()) = owner_id);
create policy specialist_memory_owner_read on public.specialist_memory
  for select to authenticated using ((select auth.uid()) = owner_id);
create policy quest_completion_evidence_owner_read on public.quest_completion_evidence
  for select to authenticated using ((select auth.uid()) = owner_id);
create policy quest_xp_corrections_owner_read on public.quest_xp_corrections
  for select to authenticated using ((select auth.uid()) = owner_id);
create policy specialist_evaluations_owner_read on public.specialist_evaluations
  for select to authenticated using ((select auth.uid()) = owner_id);

-- Corrections count toward lifetime XP as a signed append-only delta.
create or replace function public.get_lifetime_xp()
returns bigint language sql stable set search_path = ''
as $$
  select (
    coalesce((select sum(amount) from public.xp_ledger where owner_id = (select auth.uid())), 0)
    + coalesce((select sum(amount) from public.xp_ledger_adjustments where owner_id = (select auth.uid())), 0)
    + coalesce((select sum(xp_awarded) from public.health_lights_out where owner_id = (select auth.uid())), 0)
    + coalesce((select sum(signed_delta) from public.quest_xp_corrections where owner_id = (select auth.uid())), 0)
  )::bigint
$$;
revoke all on function public.get_lifetime_xp() from public, anon;
grant execute on function public.get_lifetime_xp() to authenticated;

-- ---------- helpers ----------

create or replace function public._st_habit_key(p_specialist text)
returns text language sql immutable set search_path = ''
as $$ select case p_specialist when 'companionship' then 'izzy_assigned' when 'finance' then 'payday_check' else null end $$;
revoke all on function public._st_habit_key(text) from public, anon, authenticated;

create or replace function public._st_state(p_owner uuid, p_specialist text)
returns public.specialist_habit_state language plpgsql security definer set search_path = ''
as $$
declare v_habit text := public._st_habit_key(p_specialist); r public.specialist_habit_state%rowtype;
begin
  if v_habit is null then raise exception 'Unsupported specialist'; end if;
  insert into public.specialist_habit_state (owner_id, specialist_id, habit_key)
    values (p_owner, p_specialist, v_habit) on conflict do nothing;
  select * into r from public.specialist_habit_state
    where owner_id = p_owner and specialist_id = p_specialist and habit_key = v_habit;
  return r;
end $$;
revoke all on function public._st_state(uuid, text) from public, anon, authenticated;

create or replace function public._st_authorized(p_owner uuid, p_specialist text)
returns public.specialist_authorizations language sql stable security definer set search_path = ''
as $$ select a from public.specialist_authorizations a
      where a.owner_id = p_owner and a.specialist_id = p_specialist and a.enabled $$;
revoke all on function public._st_authorized(uuid, text) from public, anon, authenticated;

-- Expired unfinished assignments retire quietly. No XP change, no penalty.
create or replace function public._st_sweep(p_owner uuid)
returns void language plpgsql security definer set search_path = ''
as $$
declare v_today date := public.quest_game_day(pg_catalog.now(), public.quest_timezone(p_owner));
begin
  update public.quest_purpose p
     set state = 'retired', retired_reason = 'expired_unfinished'
    from public.quest_instances i, public.quests q
   where p.owner_id = p_owner and p.state = 'active'
     and i.id = p.instance_id and q.id = i.quest_id
     and i.status <> 'completed'
     and i.due_date < v_today - case when q.cadence = 'weekly' then 8 else 2 end;
end $$;
revoke all on function public._st_sweep(uuid) from public, anon, authenticated;

create or replace function public._st_memory_system(
  p_owner uuid, p_specialist text, p_key text, p_kind text, p_epistemic text, p_confidence text, p_body text)
returns void language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.specialist_memory (owner_id, specialist_id, key, kind, epistemic_status, source_type, confidence, body)
    values (p_owner, p_specialist, p_key, p_kind, p_epistemic, 'derived', p_confidence, p_body)
  on conflict (owner_id, specialist_id, key) do update
    set kind = excluded.kind, epistemic_status = excluded.epistemic_status, confidence = excluded.confidence,
        body = excluded.body, status = 'active', revision = public.specialist_memory.revision + 1,
        updated_at = pg_catalog.now()
    where not public.specialist_memory.user_edited;
end $$;
revoke all on function public._st_memory_system(uuid, text, text, text, text, text, text) from public, anon, authenticated;

-- ---------- authorization ----------

create or replace function public.set_specialist_authorization(p_specialist text, p_enabled boolean, p_max_active integer default 3)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare u uuid := auth.uid();
begin
  if u is null then raise exception 'Sign-in required'; end if;
  if p_specialist not in ('companionship', 'finance') then raise exception 'Specialist not available yet'; end if;
  if p_max_active is null or p_max_active not between 1 and 5 then raise exception 'Invalid cap'; end if;
  insert into public.specialist_authorizations (owner_id, specialist_id, enabled, max_active)
    values (u, p_specialist, coalesce(p_enabled, false), p_max_active)
  on conflict (owner_id, specialist_id) do update
    set enabled = excluded.enabled, max_active = excluded.max_active, updated_at = pg_catalog.now();
  return jsonb_build_object('ok', true, 'specialist', p_specialist, 'enabled', coalesce(p_enabled, false), 'max_active', p_max_active);
end $$;
revoke all on function public.set_specialist_authorization(text, boolean, integer) from public, anon;
grant execute on function public.set_specialist_authorization(text, boolean, integer) to authenticated;

-- ---------- Assign: Izzy gives Connor a quest ----------

create or replace function public._st_make_room(p_owner uuid, p_specialist text, p_priority integer, p_cap integer)
returns text language plpgsql security definer set search_path = ''
as $$
declare v_count integer; v_victim public.quest_purpose%rowtype;
begin
  perform public._st_sweep(p_owner);
  select count(*) into v_count from public.quest_purpose
    where owner_id = p_owner and specialist_id = p_specialist and state = 'active';
  if v_count < p_cap then return 'ok'; end if;
  select * into v_victim from public.quest_purpose
    where owner_id = p_owner and specialist_id = p_specialist and state = 'active'
    order by priority desc, created_at asc limit 1;
  if v_victim.priority is null or p_priority >= v_victim.priority then return 'capacity_full'; end if;
  update public.quest_purpose set state = 'replaced', retired_reason = 'replaced_by_higher_priority'
    where instance_id = v_victim.instance_id;
  update public.quests set active = false where id = v_victim.quest_id and owner_id = p_owner;
  return 'ok';
end $$;
revoke all on function public._st_make_room(uuid, text, integer, integer) from public, anon, authenticated;

create or replace function public.assign_companion_quest_with_purpose(
  p_title text, p_description text, p_due date, p_reward text, p_cadence text,
  p_supports text default 'general', p_priority integer default 2)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare
  u uuid := auth.uid();
  b public.companion_bonds%rowtype;
  v_to uuid;
  v_auth public.specialist_authorizations%rowtype;
  v_state public.specialist_habit_state%rowtype;
  v_room text;
  v_sent jsonb;
  cq public.companion_quests%rowtype;
  v_why text;
  v_today date;
begin
  if u is null then raise exception 'Sign-in required'; end if;
  select * into b from public.companion_bonds
    where status = 'active' and u in (companion_id, inviter_id);
  if not found or b.companion_id is null or b.inviter_id is null then raise exception 'Companion connection required'; end if;
  v_to := case when u = b.companion_id then b.inviter_id else b.companion_id end;
  if p_supports not in ('shared_time', 'home_together', 'recharge', 'general') then raise exception 'Invalid supports'; end if;
  if p_priority is null or p_priority not between 1 and 3 then raise exception 'Invalid priority'; end if;
  select * into v_auth from public._st_authorized(v_to, 'companionship');
  if v_auth.owner_id is null then
    return jsonb_build_object('ok', false, 'reason', 'specialist_not_authorized');
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('st-assign:' || v_to::text, 0));
  v_room := public._st_make_room(v_to, 'companionship', p_priority, v_auth.max_active);
  if v_room <> 'ok' then return jsonb_build_object('ok', false, 'reason', v_room); end if;
  v_sent := public.companion_send_quest(p_title, p_description, p_due, p_reward, p_cadence);
  select * into cq from public.companion_quests where id = (v_sent->>'questId')::uuid;
  if not found or cq.instance_id is null then raise exception 'Quest was not placed'; end if;
  if exists (select 1 from public.quest_purpose where instance_id = cq.instance_id) then
    return jsonb_build_object('ok', true, 'idempotent', true, 'instance_id', cq.instance_id);
  end if;
  v_state := public._st_state(v_to, 'companionship');
  v_today := public.quest_game_day(pg_catalog.now(), public.quest_timezone(v_to));
  v_why := case when v_state.suggested_size = 'small' then 'recovery_small_step'
                when cq.cadence = 'weekly' then 'weekly_rhythm'
                when v_state.stage in ('awareness', 'foundation') then 'building_habit'
                else 'partner_request' end;
  insert into public.quest_purpose (
    instance_id, owner_id, quest_id, specialist_id, habit_key, assigned_by_code, assigned_by_user,
    supports_code, why_code, stage, completion_methods, priority, rule_id, source_ref, game_day)
  values (
    cq.instance_id, v_to, cq.quest_id, 'companionship', 'izzy_assigned', 'companion', u,
    p_supports, v_why, v_state.stage, array['self_reported', 'assigner_confirmed', 'manual'], p_priority,
    'companion.assigned.v1', cq.id, v_today);
  return jsonb_build_object('ok', true, 'idempotent', false, 'instance_id', cq.instance_id,
    'companion_quest_id', cq.id, 'why', v_why, 'stage', v_state.stage, 'xp_awarded', 0);
end $$;
revoke all on function public.assign_companion_quest_with_purpose(text, text, date, text, text, text, integer) from public, anon;
grant execute on function public.assign_companion_quest_with_purpose(text, text, date, text, text, text, integer) to authenticated;

create or replace function public.assigner_confirm_quest(p_companion_quest uuid)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare u uuid := auth.uid(); cq public.companion_quests%rowtype; n integer;
begin
  if u is null then raise exception 'Sign-in required'; end if;
  select * into cq from public.companion_quests where id = p_companion_quest;
  if not found or cq.from_user <> u then raise exception 'Quest not found'; end if;
  update public.quest_purpose set assigner_confirmed_at = coalesce(assigner_confirmed_at, pg_catalog.now())
    where instance_id = cq.instance_id and source_ref = cq.id;
  get diagnostics n = row_count;
  if n = 0 then raise exception 'Quest not found'; end if;
  return jsonb_build_object('ok', true, 'confirmed', true, 'xp_awarded', 0);
end $$;
revoke all on function public.assigner_confirm_quest(uuid) from public, anon;
grant execute on function public.assigner_confirm_quest(uuid) to authenticated;

-- ---------- Complete ----------

create or replace function public.complete_assigned_quest(p_instance uuid, p_evidence text, p_method text, p_request_id uuid)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare
  u uuid := auth.uid();
  p public.quest_purpose%rowtype;
  v_key text;
  cq public.companion_quests%rowtype;
  v_receipt jsonb;
  v_rev public.quest_xp_corrections%rowtype;
  v_restored boolean := false;
begin
  if u is null then raise exception 'Sign-in required'; end if;
  if p_evidence is null or p_method is null or p_request_id is null
     or p_evidence not in ('verified', 'self_reported', 'assigner_confirmed', 'estimated', 'uncertain')
     or p_method not in ('journal', 'manual', 'assigner', 'sensor') then
    raise exception 'Invalid evidence';
  end if;
  select * into p from public.quest_purpose where instance_id = p_instance and owner_id = u for update;
  if not found then raise exception 'Quest not found'; end if;
  -- Only Verified and explicit Self-reported evidence can complete automatically.
  if p_evidence in ('estimated', 'uncertain') then
    return jsonb_build_object('ok', false, 'status', 'needs_confirmation', 'xp_awarded', 0);
  end if;
  if p_evidence = 'assigner_confirmed' and p.assigner_confirmed_at is null then
    return jsonb_build_object('ok', false, 'status', 'not_confirmed', 'xp_awarded', 0);
  end if;
  v_key := case when p_method = 'manual' then 'manual' else p_evidence end;
  if not (v_key = any (p.completion_methods)) then
    return jsonb_build_object('ok', false, 'status', 'method_not_allowed', 'xp_awarded', 0);
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('st-complete:' || p_instance::text, 0));
  if exists (select 1 from public.quest_completion_evidence
             where instance_id = p_instance and superseded_at is null)
     or exists (select 1 from public.quest_completion_evidence where owner_id = u and request_id = p_request_id) then
    return jsonb_build_object('ok', true, 'already', true, 'xp_awarded', 0);
  end if;
  select * into cq from public.companion_quests where instance_id = p_instance and to_user = u;
  if found then
    v_receipt := public.companion_complete_quest(cq.id);
  else
    v_receipt := public.set_quest_instance_status_v2(p_instance, 'complete');
  end if;
  insert into public.quest_completion_evidence (owner_id, instance_id, evidence_status, method, request_id)
    values (u, p_instance, p_evidence, p_method, p_request_id);
  update public.quest_purpose set state = 'completed' where instance_id = p_instance;
  -- A corrected occurrence can be completed legitimately once: restore the corrected amount.
  select * into v_rev from public.quest_xp_corrections
    where instance_id = p_instance and kind = 'reversal'
      and not exists (select 1 from public.quest_xp_corrections r
                      where r.instance_id = p_instance and r.kind = 'restoration' and r.created_at > quest_xp_corrections.created_at)
    order by created_at desc limit 1;
  if found and v_rev.signed_delta < 0 then
    insert into public.quest_xp_corrections (owner_id, instance_id, original_ledger_id, kind, signed_delta, reason_code, request_id, actor)
      values (u, p_instance, v_rev.original_ledger_id, 'restoration', -v_rev.signed_delta, 'recompleted',
              p_request_id, u);
    v_restored := true;
  end if;
  return coalesce(v_receipt, '{}'::jsonb) || jsonb_build_object('ok', true, 'evidence', p_evidence, 'restored', v_restored);
end $$;
revoke all on function public.complete_assigned_quest(uuid, text, text, uuid) from public, anon;
grant execute on function public.complete_assigned_quest(uuid, text, text, uuid) to authenticated;

-- The journal is classified on the device. Only a claim code reaches the database, never text.
create or replace function public.complete_assigned_quest_from_claim(p_instance uuid, p_claim text, p_request_id uuid)
returns jsonb language plpgsql security definer set search_path = ''
as $$
begin
  if p_claim is null or p_claim not in ('completed', 'intention', 'negated', 'other_person', 'uncertain', 'none') then
    raise exception 'Invalid claim';
  end if;
  if p_claim = 'completed' then
    return public.complete_assigned_quest(p_instance, 'self_reported', 'journal', p_request_id);
  elsif p_claim = 'uncertain' then
    return jsonb_build_object('ok', false, 'status', 'needs_confirmation', 'xp_awarded', 0);
  end if;
  return jsonb_build_object('ok', false, 'status', 'no_action', 'claim', p_claim, 'xp_awarded', 0);
end $$;
revoke all on function public.complete_assigned_quest_from_claim(uuid, text, uuid) from public, anon;
grant execute on function public.complete_assigned_quest_from_claim(uuid, text, uuid) to authenticated;

-- ---------- Correct (transparent, append-only) ----------

create or replace function public.correct_assigned_completion(p_instance uuid, p_reason text, p_request_id uuid)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare
  u uuid := auth.uid();
  p public.quest_purpose%rowtype;
  i public.quest_instances%rowtype;
  led public.xp_ledger%rowtype;
  v_amount integer := 0;
begin
  if u is null then raise exception 'Sign-in required'; end if;
  if p_reason is null or p_request_id is null or p_reason not in ('marked_in_error', 'duplicate_report', 'wrong_day') then
    raise exception 'Invalid correction';
  end if;
  select * into p from public.quest_purpose where instance_id = p_instance and owner_id = u for update;
  if not found then raise exception 'Quest not found'; end if;
  if exists (select 1 from public.quest_xp_corrections where owner_id = u and request_id = p_request_id) then
    return jsonb_build_object('ok', true, 'already', true, 'xp_delta', 0);
  end if;
  select * into i from public.quest_instances where id = p_instance and owner_id = u for update;
  if not found or i.status <> 'completed' then
    return jsonb_build_object('ok', false, 'status', 'not_completed', 'xp_delta', 0);
  end if;
  if p.created_at < pg_catalog.now() - interval '30 days' then
    return jsonb_build_object('ok', false, 'status', 'window_closed', 'xp_delta', 0);
  end if;
  select * into led from public.xp_ledger where instance_id = p_instance and owner_id = u;
  if found then v_amount := led.amount; end if;
  insert into public.quest_xp_corrections (owner_id, instance_id, original_ledger_id, kind, signed_delta, reason_code, request_id, actor)
    values (u, p_instance, led.id, 'reversal', -v_amount, p_reason, p_request_id, u);
  update public.quest_instances set status = 'available', completed_at = null where id = p_instance;
  update public.companion_quests set status = 'accepted', completed_at = null
    where instance_id = p_instance and status = 'completed';
  update public.quest_completion_evidence set superseded_at = pg_catalog.now()
    where instance_id = p_instance and superseded_at is null;
  update public.quest_purpose set state = 'active', retired_reason = null where instance_id = p_instance;
  perform public._st_memory_system(u, p.specialist_id, 'last_correction', 'context', 'verified', 'high',
    'A completion was corrected as an honest mistake. Other progress is unchanged.');
  return jsonb_build_object('ok', true, 'xp_delta', -v_amount, 'message', 'Corrected an accidental completion. Your other progress is unchanged.');
end $$;
revoke all on function public.correct_assigned_completion(uuid, text, uuid) from public, anon;
grant execute on function public.correct_assigned_completion(uuid, text, uuid) to authenticated;

-- ---------- Evaluate + Adapt ----------

create or replace function public.specialist_evaluate(p_specialist text default 'companionship')
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare
  u uuid := auth.uid();
  v_habit text := public._st_habit_key(p_specialist);
  st public.specialist_habit_state%rowtype;
  v_n integer; v_c integer; v_through timestamptz;
  v_outcome text; v_stage text; v_adapt text := 'none'; v_size text; v_remind text;
  v_stages text[] := array['awareness','foundation','building','consistency','independence','mastery','maintenance'];
  v_idx integer;
begin
  if u is null then raise exception 'Sign-in required'; end if;
  if v_habit is null then raise exception 'Unsupported specialist'; end if;
  perform public._st_sweep(u);
  st := public._st_state(u, p_specialist);
  select count(*), count(*) filter (where state = 'completed'), max(created_at)
    into v_n, v_c, v_through
    from (select state, created_at from public.quest_purpose
           where owner_id = u and specialist_id = p_specialist
             and (state = 'completed' or (state = 'retired' and retired_reason = 'expired_unfinished'))
           order by created_at desc limit 3) t;
  if v_n < 2 or v_through is null then
    return jsonb_build_object('ok', true, 'outcome', 'insufficient', 'stage', st.stage, 'resolved', v_n);
  end if;
  if exists (select 1 from public.specialist_evaluations
             where owner_id = u and specialist_id = p_specialist and habit_key = v_habit and evidence_through = v_through) then
    return jsonb_build_object('ok', true, 'already', true, 'stage', st.stage, 'outcome', 'unchanged');
  end if;
  v_idx := array_position(v_stages, st.stage);
  v_stage := st.stage; v_size := st.suggested_size; v_remind := st.reminder_level;
  if v_n >= 3 and v_c = v_n then
    v_outcome := 'advance'; v_idx := least(v_idx + 1, array_length(v_stages, 1)); v_stage := v_stages[v_idx];
    v_size := 'normal';
    v_remind := case when v_idx <= 3 then 'full' when v_idx <= 5 then 'light' else 'none' end;
    v_adapt := case when v_remind <> st.reminder_level then 'fewer_reminders' else 'none' end;
  elsif v_c * 2 < v_n then
    -- A genuine setback is not punished: the stage is kept and the next step gets smaller.
    v_outcome := 'simplify'; v_size := 'small'; v_adapt := 'smaller_next_step';
  else
    v_outcome := 'holding';
  end if;
  insert into public.specialist_evaluations
    (owner_id, specialist_id, habit_key, evidence_through, resolved_count, completed_count, outcome, stage_before, stage_after, adaptation_code)
    values (u, p_specialist, v_habit, v_through, v_n, v_c, v_outcome, st.stage, v_stage, v_adapt);
  update public.specialist_habit_state
     set stage = v_stage, suggested_size = v_size, reminder_level = v_remind,
         consecutive_completed = case when v_outcome = 'advance' then consecutive_completed + 1
                                      when v_outcome = 'simplify' then 0 else consecutive_completed end,
         last_evaluated_at = pg_catalog.now()
   where owner_id = u and specialist_id = p_specialist and habit_key = v_habit;
  perform public._st_memory_system(u, p_specialist, 'recent_follow_through', 'habit', 'verified', 'high',
    'Completed ' || v_c || ' of the last ' || v_n || ' assigned quests.');
  if v_outcome = 'simplify' then
    perform public._st_memory_system(u, p_specialist, 'size_hint', 'strategy', 'interpretation', 'low',
      'Smaller next steps may fit better right now. This is a guess, not a fact.');
  elsif v_outcome = 'advance' then
    perform public._st_memory_system(u, p_specialist, 'size_hint', 'strategy', 'interpretation', 'low',
      'Follow-through looks steady, so fewer reminders may be enough. This is a guess, not a fact.');
  end if;
  return jsonb_build_object('ok', true, 'outcome', v_outcome, 'stage', v_stage, 'adaptation', v_adapt,
    'resolved', v_n, 'completed', v_c, 'suggested_size', v_size, 'reminder_level', v_remind);
end $$;
revoke all on function public.specialist_evaluate(text) from public, anon;
grant execute on function public.specialist_evaluate(text) to authenticated;

-- ---------- Memory (owner can inspect, edit, retract) ----------

create or replace function public.specialist_memory_save(
  p_specialist text, p_key text, p_kind text, p_epistemic text, p_body text)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare u uuid := auth.uid();
begin
  if u is null then raise exception 'Sign-in required'; end if;
  if p_specialist not in ('companionship', 'finance') then raise exception 'Specialist not available yet'; end if;
  -- Only the system can mark something Verified. The owner's own statements are Self-reported.
  if p_epistemic not in ('self_reported', 'interpretation', 'unknown') then raise exception 'Invalid status'; end if;
  if not public._st_text_ok(p_body) then raise exception 'Memory cannot include amounts or long numbers'; end if;
  insert into public.specialist_memory (owner_id, specialist_id, key, kind, epistemic_status, source_type, confidence, body, user_edited)
    values (u, p_specialist, p_key, p_kind, p_epistemic, 'manual', 'medium', btrim(p_body), true)
  on conflict (owner_id, specialist_id, key) do update
    set kind = excluded.kind, epistemic_status = excluded.epistemic_status, source_type = 'manual',
        body = excluded.body, status = 'active', user_edited = true,
        revision = public.specialist_memory.revision + 1, updated_at = pg_catalog.now();
  return jsonb_build_object('ok', true);
end $$;
revoke all on function public.specialist_memory_save(text, text, text, text, text) from public, anon;
grant execute on function public.specialist_memory_save(text, text, text, text, text) to authenticated;

create or replace function public.specialist_memory_retract(p_id uuid)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare u uuid := auth.uid(); n integer;
begin
  if u is null then raise exception 'Sign-in required'; end if;
  update public.specialist_memory set status = 'retracted', user_edited = true,
    revision = revision + 1, updated_at = pg_catalog.now()
    where id = p_id and owner_id = u;
  get diagnostics n = row_count;
  return jsonb_build_object('ok', n = 1);
end $$;
revoke all on function public.specialist_memory_retract(uuid) from public, anon;
grant execute on function public.specialist_memory_retract(uuid) to authenticated;

-- ---------- Finance: calendar-driven payday quest, no amounts ----------

create or replace function public.specialist_generate_payday()
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare
  u uuid := auth.uid();
  v_auth public.specialist_authorizations%rowtype;
  v_today date;
  v_state public.specialist_habit_state%rowtype;
  v_quest uuid; v_inst uuid; v_room text;
begin
  if u is null then raise exception 'Sign-in required'; end if;
  select * into v_auth from public._st_authorized(u, 'finance');
  if v_auth.owner_id is null then return jsonb_build_object('ok', false, 'reason', 'specialist_not_authorized'); end if;
  v_today := public.quest_today();
  if not public.finance_payday_allowed(v_today) then return jsonb_build_object('ok', true, 'created', false, 'reason', 'no_payday_today'); end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('st-payday:' || u::text || ':' || v_today::text, 0));
  if exists (select 1 from public.finance_payday_checks where owner_id = u and payday = v_today)
     or exists (select 1 from public.quest_purpose where owner_id = u and rule_id = 'finance.payday_check.v1' and game_day = v_today) then
    return jsonb_build_object('ok', true, 'created', false, 'reason', 'already_exists');
  end if;
  v_room := public._st_make_room(u, 'finance', 1, v_auth.max_active);
  if v_room <> 'ok' then return jsonb_build_object('ok', false, 'reason', v_room); end if;
  v_state := public._st_state(u, 'finance');
  insert into public.quests (owner_id, title, domain, cadence, scheduled_for, quest_type)
    values (u, 'Complete my payday money check', 'finance', 'once', v_today, 'scheduled') returning id into v_quest;
  insert into public.quest_instances (owner_id, quest_id, due_date) values (u, v_quest, v_today) returning id into v_inst;
  insert into public.quest_purpose (instance_id, owner_id, quest_id, specialist_id, habit_key, assigned_by_code,
      supports_code, why_code, stage, completion_methods, priority, rule_id, game_day)
    values (v_inst, u, v_quest, 'finance', 'payday_check', 'finance_director', 'payday_review', 'payday_today',
      v_state.stage, array['self_reported', 'manual'], 1, 'finance.payday_check.v1', v_today);
  return jsonb_build_object('ok', true, 'created', true, 'instance_id', v_inst, 'xp_awarded', 0);
end $$;
revoke all on function public.specialist_generate_payday() from public, anon;
grant execute on function public.specialist_generate_payday() to authenticated;

-- complete_payday_check adopts a generated payday quest instead of creating a second one,
-- so the same payday can never pay twice. Otherwise unchanged from 202611260010.
create or replace function public.complete_payday_check(p_payday date, p_decision text, p_request_id uuid)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare
  v_owner uuid := auth.uid();
  v_today date;
  v_existing public.finance_payday_checks%rowtype;
  v_quest uuid;
  v_instance uuid;
  v_award jsonb;
  v_xp integer := 0;
begin
  if v_owner is null then raise exception 'Sign-in required'; end if;
  if p_request_id is null or p_decision is null
     or p_decision not in ('minimum_only', 'review_needed', 'extra_payment') then
    raise exception 'Invalid payday check';
  end if;
  if not public.finance_payday_allowed(p_payday) then raise exception 'Select a scheduled payday'; end if;
  v_today := public.quest_today();
  if p_payday > v_today then raise exception 'This payday check is not open yet'; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('payday:' || v_owner::text || ':' || p_payday::text, 0));
  select * into v_existing from public.finance_payday_checks
    where owner_id = v_owner and (payday = p_payday or request_id = p_request_id)
    limit 1;
  if found then
    return jsonb_build_object('already', true, 'xp_awarded', 0, 'payday', v_existing.payday, 'decision', v_existing.decision);
  end if;
  select quest_id, instance_id into v_quest, v_instance from public.quest_purpose
    where owner_id = v_owner and rule_id = 'finance.payday_check.v1' and game_day = p_payday
    limit 1;
  if v_instance is null then
    insert into public.quests (owner_id, title, domain, cadence, scheduled_for, quest_type)
    values (v_owner, 'Complete my payday money check', 'finance', 'once', p_payday, 'scheduled')
    returning id into v_quest;
    insert into public.quest_instances (owner_id, quest_id, due_date)
    values (v_owner, v_quest, p_payday)
    returning id into v_instance;
  else
    update public.quests set active = true where id = v_quest and owner_id = v_owner;
  end if;
  v_award := public.set_quest_instance_status_v2(v_instance, 'complete');
  v_xp := coalesce((v_award->>'xp_awarded')::integer, 0);
  insert into public.finance_payday_checks (owner_id, payday, decision, request_id, quest_id, instance_id)
  values (v_owner, p_payday, p_decision, p_request_id, v_quest, v_instance);
  if exists (select 1 from public.quest_purpose where instance_id = v_instance) then
    update public.quest_purpose set state = 'completed', retired_reason = null where instance_id = v_instance;
    insert into public.quest_completion_evidence (owner_id, instance_id, evidence_status, method, request_id)
      values (v_owner, v_instance, 'self_reported', 'manual', p_request_id)
    on conflict do nothing;
  end if;
  return jsonb_build_object(
    'already', false, 'xp_awarded', v_xp, 'payday', p_payday, 'decision', p_decision, 'quest_id', v_quest);
exception when unique_violation then
  select * into v_existing from public.finance_payday_checks
    where owner_id = v_owner and (payday = p_payday or request_id = p_request_id)
    limit 1;
  return jsonb_build_object('already', true, 'xp_awarded', 0, 'payday', coalesce(v_existing.payday, p_payday), 'decision', v_existing.decision);
end $$;
revoke all on function public.complete_payday_check(date, text, uuid) from public, anon;
grant execute on function public.complete_payday_check(date, text, uuid) to authenticated;
