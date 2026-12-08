-- TEST only. Secret rewards stay hidden until the quest is finished. They pay 0 XP.
-- The older goal-count table is renamed so this inbox can use companion_rewards.
-- Reverse with supabase/rollbacks/202612060080_izzy_reward_inbox_down.sql.

alter table public.companion_rewards rename to companion_goal_rewards;

do $$
declare def text;
begin
  def := pg_get_functiondef('public.companion_set_reward(text, integer)'::regprocedure);
  def := replace(def, 'public.companion_rewards', 'public.companion_goal_rewards');
  execute def;
  def := pg_get_functiondef('public.companion_state()'::regprocedure);
  def := replace(def, 'public.companion_rewards', 'public.companion_goal_rewards');
  def := replace(def, '''rewardText'', q.reward_text, ', '');
  execute def;
end $$;

alter table public.companion_quests add column deck_card text null check (deck_card is null or char_length(deck_card) <= 8);

create table public.companion_rewards (
  id uuid primary key default gen_random_uuid(),
  bond_id uuid not null references public.companion_bonds(id) on delete cascade,
  author_id uuid not null references auth.users(id),
  quest_id uuid references public.companion_quests(id) on delete set null deferrable initially deferred,
  body text not null check (char_length(btrim(body)) between 1 and 200),
  status text not null default 'offered' check (status in ('offered', 'earned', 'fulfilled', 'withdrawn')),
  created_at timestamptz not null default pg_catalog.now(),
  earned_at timestamptz null,
  fulfilled_at timestamptz null,
  withdrawn_at timestamptz null
);
create unique index companion_rewards_quest on public.companion_rewards (quest_id) where quest_id is not null;
alter table public.companion_rewards enable row level security;
create policy companion_secret_rewards_author on public.companion_rewards
  for select to authenticated using (author_id = (select auth.uid()));
revoke all on public.companion_rewards from public, anon, authenticated;
grant select on public.companion_rewards to authenticated;

create table public.companion_quest_drafts (
  id uuid primary key default gen_random_uuid(),
  bond_id uuid not null references public.companion_bonds(id) on delete cascade,
  author_id uuid not null references auth.users(id),
  source text not null check (source in ('manual', 'sheet', 'deck')),
  source_key text unique,
  title text not null check (char_length(btrim(title)) between 1 and 120),
  description text check (description is null or char_length(description) <= 500),
  due_on date,
  cadence text not null default 'daily' check (cadence in ('daily', 'weekly')),
  reward_body text check (reward_body is null or char_length(reward_body) <= 200),
  created_at timestamptz not null default pg_catalog.now(),
  updated_at timestamptz not null default pg_catalog.now()
);
alter table public.companion_quest_drafts enable row level security;
create policy companion_quest_drafts_author on public.companion_quest_drafts
  for all to authenticated using (author_id = (select auth.uid())) with check (author_id = (select auth.uid()));
revoke all on public.companion_quest_drafts from public, anon, authenticated;
grant select, insert, update, delete on public.companion_quest_drafts to authenticated;

insert into public.companion_rewards(bond_id, author_id, quest_id, body, status, earned_at)
select q.bond_id, q.from_user, q.id, btrim(q.reward_text),
  case when q.status = 'completed' then 'earned' else 'offered' end,
  case when q.status = 'completed' then q.completed_at else null end
from public.companion_quests q
where q.reward_text is not null and char_length(btrim(q.reward_text)) between 1 and 200;
update public.companion_quests set reward_text = null where reward_text is not null;

create function public.companion_reward_redirect()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.reward_text is not null and char_length(btrim(new.reward_text)) between 1 and 200 then
    insert into public.companion_rewards(bond_id, author_id, quest_id, body, status)
    values (new.bond_id, new.from_user, new.id, btrim(new.reward_text), 'offered')
    on conflict (quest_id) where quest_id is not null do nothing;
    new.reward_text := null;
  end if;
  return new;
end $$;
create trigger companion_reward_redirect
  before insert or update of reward_text on public.companion_quests
  for each row execute function public.companion_reward_redirect();

create function public.companion_reward_earn()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.status = 'completed' and old.status is distinct from 'completed' then
    update public.companion_rewards
      set status = 'earned', earned_at = pg_catalog.now()
      where quest_id = new.id and status = 'offered';
  end if;
  return new;
end $$;
create trigger companion_reward_earn
  after update of status on public.companion_quests
  for each row execute function public.companion_reward_earn();

create function public.companion_send_quest_v2(
  p_title text, p_description text, p_due date, p_cadence text,
  p_card_key text default null, p_reward_text text default null, p_draft uuid default null
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  placed jsonb;
  v_id uuid;
  v_reward uuid;
begin
  if auth.uid() is null then raise exception 'Sign-in required'; end if;
  if p_card_key is not null and char_length(p_card_key) > 8 then raise exception 'Invalid card'; end if;
  placed := public.companion_send_quest(p_title, p_description, p_due, null, p_cadence);
  v_id := (placed->>'questId')::uuid;
  update public.companion_quests set deck_card = p_card_key where id = v_id;
  if nullif(btrim(coalesce(p_reward_text, '')), '') is not null then
    insert into public.companion_rewards(bond_id, author_id, quest_id, body)
    select bond_id, from_user, id, btrim(p_reward_text) from public.companion_quests where id = v_id
    returning id into v_reward;
  end if;
  if p_draft is not null then
    delete from public.companion_quest_drafts where id = p_draft and author_id = auth.uid();
  end if;
  return placed || jsonb_build_object('rewardId', v_reward);
end $$;
revoke all on function public.companion_send_quest_v2(text, text, date, text, text, text, uuid) from public, anon;
grant execute on function public.companion_send_quest_v2(text, text, date, text, text, text, uuid) to authenticated;

create function public.companion_draft_save(p_id uuid, p_title text, p_description text, p_due date, p_cadence text, p_reward text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  u uuid := auth.uid();
  b uuid;
  v_title text := btrim(p_title);
  v_id uuid := coalesce(p_id, gen_random_uuid());
begin
  if u is null then raise exception 'Sign-in required'; end if;
  select id into b from public.companion_bonds where status = 'active' and companion_id = u;
  if b is null then raise exception 'Companion connection required'; end if;
  if v_title is null or char_length(v_title) not between 1 and 120 then raise exception 'Invalid title'; end if;
  insert into public.companion_quest_drafts(id, bond_id, author_id, source, title, description, due_on, cadence, reward_body)
  values (v_id, b, u, 'manual', v_title, nullif(btrim(coalesce(p_description, '')), ''), p_due, case when p_cadence = 'weekly' then 'weekly' else 'daily' end, nullif(btrim(coalesce(p_reward, '')), ''))
  on conflict (id) do update set title = excluded.title, description = excluded.description, due_on = excluded.due_on, cadence = excluded.cadence, reward_body = excluded.reward_body, updated_at = pg_catalog.now()
  where companion_quest_drafts.author_id = u;
  return v_id;
end $$;
revoke all on function public.companion_draft_save(uuid, text, text, date, text, text) from public, anon;
grant execute on function public.companion_draft_save(uuid, text, text, date, text, text) to authenticated;

create function public.companion_draft_delete(p_id uuid)
returns void language plpgsql security definer set search_path = ''
as $$
begin
  if auth.uid() is null then raise exception 'Sign-in required'; end if;
  delete from public.companion_quest_drafts where id = p_id and author_id = auth.uid();
end $$;
revoke all on function public.companion_draft_delete(uuid) from public, anon;
grant execute on function public.companion_draft_delete(uuid) to authenticated;

create function public.companion_inbox()
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare u uuid := auth.uid();
begin
  if u is null then raise exception 'Sign-in required'; end if;
  return jsonb_build_object(
    'drafts', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'title', title, 'description', description, 'source', source, 'dueOn', due_on, 'rewardBody', reward_body) order by created_at) from public.companion_quest_drafts where author_id = u), '[]'::jsonb),
    'rewards', coalesce((select jsonb_agg(jsonb_build_object('id', r.id, 'questId', r.quest_id, 'questTitle', q.title, 'body', r.body, 'status', r.status, 'earnedAt', r.earned_at, 'fulfilledAt', r.fulfilled_at) order by r.created_at) from public.companion_rewards r left join public.companion_quests q on q.id = r.quest_id where r.author_id = u), '[]'::jsonb)
  );
end $$;
revoke all on function public.companion_inbox() from public, anon;
grant execute on function public.companion_inbox() to authenticated;

create function public.companion_reward_fulfill(p_id uuid)
returns void language plpgsql security definer set search_path = ''
as $$
begin
  if auth.uid() is null then raise exception 'Sign-in required'; end if;
  update public.companion_rewards set status = 'fulfilled', fulfilled_at = pg_catalog.now()
  where id = p_id and author_id = auth.uid() and status = 'earned';
  if not found then raise exception 'Reward cannot be given'; end if;
end $$;
revoke all on function public.companion_reward_fulfill(uuid) from public, anon;
grant execute on function public.companion_reward_fulfill(uuid) to authenticated;

create function public.companion_reward_withdraw(p_id uuid)
returns void language plpgsql security definer set search_path = ''
as $$
begin
  if auth.uid() is null then raise exception 'Sign-in required'; end if;
  update public.companion_rewards set status = 'withdrawn', withdrawn_at = pg_catalog.now()
  where id = p_id and author_id = auth.uid() and status = 'offered';
  if not found then raise exception 'Reward cannot be withdrawn'; end if;
end $$;
revoke all on function public.companion_reward_withdraw(uuid) from public, anon;
grant execute on function public.companion_reward_withdraw(uuid) to authenticated;

create function public.companion_my_rewards()
returns jsonb language sql stable security definer set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', r.id, 'questTitle', q.title, 'body', r.body, 'status', r.status, 'earnedAt', r.earned_at, 'fulfilledAt', r.fulfilled_at
  )), '[]'::jsonb)
  from public.companion_rewards r
  join public.companion_quests q on q.id = r.quest_id
  where q.to_user = (select auth.uid()) and r.status in ('earned', 'fulfilled')
$$;
revoke all on function public.companion_my_rewards() from public, anon;
grant execute on function public.companion_my_rewards() to authenticated;
