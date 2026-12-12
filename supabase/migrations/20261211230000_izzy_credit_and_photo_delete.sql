-- Round 2 of Izzy's companion redesign. Additive; rollback in supabase/rollbacks/20261211230000_izzy_credit_and_photo_delete_down.sql.
-- 1. "Give Izzy credit": her linked partner logs something she did; the XP is HERS only, capped per
--    game day, and she can undo any entry (undo removes that credit row from her total; never negative).
-- 2. Izzy can delete a reward photo she attached at any time, even after it was unlocked.

create table if not exists public.companion_credits (
  id uuid primary key default gen_random_uuid(),
  bond_id uuid not null references public.companion_bonds(id) on delete cascade,
  giver_id uuid not null references auth.users(id) on delete cascade,
  subject_id uuid not null references auth.users(id) on delete cascade,
  request_id uuid not null,
  title text not null check (char_length(btrim(title)) between 1 and 80),
  xp_awarded integer not null check (xp_awarded between 1 and 10),
  game_day date not null,
  voided_at timestamptz,
  voided_by uuid,
  created_at timestamptz not null default pg_catalog.now(),
  unique (giver_id, request_id),
  check (giver_id <> subject_id)
);
create index if not exists companion_credits_subject_idx on public.companion_credits (subject_id, game_day);
alter table public.companion_credits enable row level security;
drop policy if exists companion_credits_read on public.companion_credits;
create policy companion_credits_read on public.companion_credits
  for select to authenticated using ((select auth.uid()) in (giver_id, subject_id));
revoke all on public.companion_credits from public, anon, authenticated;
grant select on public.companion_credits to authenticated;

-- Server copy of IZZY_CREDIT in lib/izzyCompanion/config.ts (tests keep them in step).
create or replace function public._companion_credit_config()
returns jsonb language sql immutable set search_path = '' as $$
  select pg_catalog.jsonb_build_object('xpPerCredit', 3, 'dailyCap', 3)
$$;
revoke all on function public._companion_credit_config() from public, anon, authenticated;

create or replace function public.companion_give_credit(p_request uuid, p_title text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  u uuid := auth.uid();
  b public.companion_bonds%rowtype;
  v_title text := btrim(coalesce(p_title, ''));
  v_cfg jsonb := public._companion_credit_config();
  v_today date;
  v_used integer;
  v_existing public.companion_credits%rowtype;
  v_id uuid;
begin
  if u is null then raise exception 'Sign-in required'; end if;
  if p_request is null then raise exception 'Invalid credit'; end if;
  if char_length(v_title) not between 1 and 80 then raise exception 'Invalid title'; end if;
  -- Only the linked partner (the bond inviter) can give the companion credit.
  select * into b from public.companion_bonds where status = 'active' and inviter_id = u and companion_id is not null for update;
  if not found then raise exception 'Partner connection required'; end if;
  select * into v_existing from public.companion_credits where giver_id = u and request_id = p_request;
  if found then
    return pg_catalog.jsonb_build_object('creditId', v_existing.id, 'already', true, 'xpAwarded', 0);
  end if;
  v_today := public.quest_game_day(pg_catalog.now(), public.quest_timezone(b.companion_id));
  select pg_catalog.count(*) into v_used from public.companion_credits
    where subject_id = b.companion_id and game_day = v_today and voided_at is null;
  if v_used >= (v_cfg->>'dailyCap')::integer then raise exception 'Daily credit limit reached'; end if;
  insert into public.companion_credits(bond_id, giver_id, subject_id, request_id, title, xp_awarded, game_day)
    values (b.id, u, b.companion_id, p_request, v_title, (v_cfg->>'xpPerCredit')::integer, v_today)
    returning id into v_id;
  return pg_catalog.jsonb_build_object('creditId', v_id, 'already', false, 'xpAwarded', (v_cfg->>'xpPerCredit')::integer,
    'remaining', (v_cfg->>'dailyCap')::integer - v_used - 1);
end $$;
revoke all on function public.companion_give_credit(uuid, text) from public, anon;
grant execute on function public.companion_give_credit(uuid, text) to authenticated;

-- Only the person who received the credit can undo it.
create or replace function public.companion_undo_credit(p_credit uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare u uuid := auth.uid(); c public.companion_credits%rowtype;
begin
  if u is null then raise exception 'Sign-in required'; end if;
  select * into c from public.companion_credits where id = p_credit and subject_id = u for update;
  if not found then raise exception 'Credit not found'; end if;
  if c.voided_at is not null then return pg_catalog.jsonb_build_object('undone', true, 'already', true); end if;
  update public.companion_credits set voided_at = pg_catalog.now(), voided_by = u where id = c.id;
  return pg_catalog.jsonb_build_object('undone', true, 'already', false, 'removed', c.xp_awarded);
end $$;
revoke all on function public.companion_undo_credit(uuid) from public, anon;
grant execute on function public.companion_undo_credit(uuid) to authenticated;

create or replace function public.companion_credit_status()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  u uuid := auth.uid();
  b public.companion_bonds%rowtype;
  v_cfg jsonb := public._companion_credit_config();
  v_today date;
begin
  if u is null then raise exception 'Sign-in required'; end if;
  select * into b from public.companion_bonds where status = 'active' and u in (inviter_id, companion_id) limit 1;
  if not found or b.companion_id is null then
    return pg_catalog.jsonb_build_object('linked', false, 'credits', '[]'::jsonb);
  end if;
  v_today := public.quest_game_day(pg_catalog.now(), public.quest_timezone(b.companion_id));
  return pg_catalog.jsonb_build_object(
    'linked', true,
    'role', case when b.inviter_id = u then 'giver' else 'receiver' end,
    'gameDay', v_today,
    'xpPerCredit', (v_cfg->>'xpPerCredit')::integer,
    'dailyCap', (v_cfg->>'dailyCap')::integer,
    'usedToday', (select pg_catalog.count(*) from public.companion_credits where subject_id = b.companion_id and game_day = v_today and voided_at is null),
    'credits', coalesce((select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('id', id, 'title', title, 'xp', xp_awarded, 'gameDay', game_day, 'undone', voided_at is not null) order by created_at desc)
      from (select * from public.companion_credits where bond_id = b.id and created_at > pg_catalog.now() - interval '7 days' order by created_at desc limit 10) recent), '[]'::jsonb)
  );
end $$;
revoke all on function public.companion_credit_status() from public, anon;
grant execute on function public.companion_credit_status() to authenticated;

-- The author can remove her photo from any reward, at any status. The file is queued for deletion
-- and removed from Storage by companion_reward_photo_sweep (called by /api/companion/reward-photo DELETE).
create or replace function public.companion_reward_photo_delete(p_reward uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare r public.companion_rewards%rowtype;
begin
  if auth.uid() is null then raise exception 'Sign-in required'; end if;
  select * into r from public.companion_rewards where id = p_reward and author_id = auth.uid() for update;
  if not found or r.photo_path is null then raise exception 'Photo not found'; end if;
  perform public._reward_photo_trash(r.photo_path, r.author_id);
  update public.companion_rewards
    set photo_path = null, photo_type = null, photo_bytes = null,
        body = case when char_length(btrim(coalesce(body, ''))) < 1 then 'Photo removed' else body end
    where id = r.id;
end $$;
revoke all on function public.companion_reward_photo_delete(uuid) from public, anon;
grant execute on function public.companion_reward_photo_delete(uuid) to authenticated;

-- Add one owner-only term to lifetime_xp_total, keeping every term other branches added. Idempotent.
do $patch$
declare
  v_def text := pg_catalog.pg_get_functiondef('public.lifetime_xp_total(uuid)'::regprocedure);
begin
  if pg_catalog.strpos(v_def, 'companion_credits') = 0 then
    if pg_catalog.strpos(v_def, ')::bigint') = 0 then raise exception 'lifetime_xp_total shape changed; patch by hand'; end if;
    v_def := pg_catalog.regexp_replace(v_def, '\n(\s*)\)::bigint', E'\n    + coalesce((select sum(xp_awarded) from public.companion_credits where subject_id = p_owner and voided_at is null), 0)\n\\1)::bigint');
    execute v_def;
  end if;
end
$patch$;
revoke all on function public.lifetime_xp_total(uuid) from public, anon, authenticated;
