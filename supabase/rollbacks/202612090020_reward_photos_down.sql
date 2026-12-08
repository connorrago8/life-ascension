-- Reverse hidden photo rewards. Restores the functions as 202612060080_izzy_reward_inbox.sql defined them.
-- Photo files are removed with the Storage API (direct deletes from storage tables are blocked by Supabase).
-- Empty and delete the `reward-photos` bucket there; this script drops its policies and leaves the bucket private.

drop trigger if exists companion_reward_photo_quest_delete on public.companion_quests;
drop trigger if exists companion_reward_photo_row_delete on public.companion_rewards;
drop function if exists public.companion_reward_photo_on_quest_delete();
drop function if exists public.companion_reward_photo_on_delete();
drop function if exists public.companion_reward_photo_sweep();
drop function if exists public.companion_reward_photo_path(uuid);
drop function if exists public.companion_reward_for_instance(uuid);
drop function if exists public.companion_reward_photo_set(uuid, text);
drop function if exists public.companion_send_quest_v2(text, text, date, text, text, text, uuid, text);

do $storage$
begin
  if to_regclass('storage.objects') is not null then
    execute 'drop policy if exists reward_photos_read on storage.objects';
    execute 'drop policy if exists reward_photos_insert on storage.objects';
    execute 'drop policy if exists reward_photos_delete on storage.objects';
  end if;
end
$storage$;

drop function if exists public.reward_photo_readable(text);
drop function if exists public._reward_photo_check(text);
drop function if exists public._reward_photo_trash(text, uuid);
drop table if exists public.companion_reward_photo_trash;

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

create or replace function public.companion_reward_withdraw(p_id uuid)
returns void language plpgsql security definer set search_path = ''
as $$
begin
  if auth.uid() is null then raise exception 'Sign-in required'; end if;
  update public.companion_rewards set status = 'withdrawn', withdrawn_at = pg_catalog.now()
  where id = p_id and author_id = auth.uid() and status = 'offered';
  if not found then raise exception 'Reward cannot be withdrawn'; end if;
end $$;

create or replace function public.companion_my_rewards()
returns jsonb language sql stable security definer set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', r.id, 'questTitle', q.title, 'body', r.body, 'status', r.status, 'earnedAt', r.earned_at, 'fulfilledAt', r.fulfilled_at
  )), '[]'::jsonb)
  from public.companion_rewards r
  join public.companion_quests q on q.id = r.quest_id
  where q.to_user = (select auth.uid()) and r.status in ('earned', 'fulfilled')
$$;

create or replace function public.companion_inbox()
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

-- Photo-only rewards would break the old words-required rule; give them a placeholder first.
update public.companion_rewards set body = 'Photo reward' where char_length(btrim(body)) < 1;
alter table public.companion_rewards drop constraint companion_rewards_body_check;
alter table public.companion_rewards add constraint companion_rewards_body_check
  check (char_length(btrim(body)) >= 1 and char_length(btrim(body)) <= 200);
drop index if exists public.companion_rewards_photo_path;
alter table public.companion_rewards drop column if exists photo_path, drop column if exists photo_type, drop column if exists photo_bytes;
