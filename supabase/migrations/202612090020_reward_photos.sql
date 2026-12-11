-- TEST only. Hidden photo rewards: Izzy (or Connor) can attach one private photo to a secret reward.
-- The recipient sees only a generic mystery card until the linked quest is completed.
-- The file lives in the private `reward-photos` bucket, is read only through RLS, and is served
-- through short-lived signed URLs. Additive. Reverse with supabase/rollbacks/202612090020_reward_photos_down.sql.

alter table public.companion_rewards
  add column photo_path text null
    check (photo_path is null or photo_path ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}\.(jpg|png|webp)$'),
  add column photo_type text null check (photo_type is null or photo_type in ('image/jpeg', 'image/png', 'image/webp')),
  add column photo_bytes integer null check (photo_bytes is null or photo_bytes between 1 and 10485760);
create unique index companion_rewards_photo_path on public.companion_rewards (photo_path) where photo_path is not null;

-- A reward needs words or a photo.
alter table public.companion_rewards drop constraint companion_rewards_body_check;
alter table public.companion_rewards add constraint companion_rewards_body_check
  check (char_length(btrim(body)) <= 200 and (char_length(btrim(body)) >= 1 or photo_path is not null));

-- Files waiting to be removed from Storage. Not readable by clients; drained by companion_reward_photo_sweep().
create table public.companion_reward_photo_trash (
  path text primary key,
  author_id uuid not null,
  queued_at timestamptz not null default pg_catalog.now()
);
alter table public.companion_reward_photo_trash enable row level security;
revoke all on public.companion_reward_photo_trash from public, anon, authenticated;

create function public.reward_photo_readable(p_name text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.companion_rewards r
    join public.companion_quests q on q.id = r.quest_id
    where r.photo_path = p_name
      and q.to_user = (select auth.uid())
      and r.status in ('earned', 'fulfilled')
  )
$$;
revoke all on function public.reward_photo_readable(text) from public, anon;
grant execute on function public.reward_photo_readable(text) to authenticated;

-- Private bucket and storage policies. Skipped where this database has no Storage schema.
do $bucket$
begin
  if to_regclass('storage.buckets') is null then return; end if;
  insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
  values ('reward-photos', 'reward-photos', false, 10485760, array['image/jpeg','image/png','image/webp']::text[])
  on conflict (id) do update
    set public = false, file_size_limit = 10485760, allowed_mime_types = array['image/jpeg','image/png','image/webp']::text[];
  execute 'drop policy if exists reward_photos_read on storage.objects';
  execute 'drop policy if exists reward_photos_insert on storage.objects';
  execute 'drop policy if exists reward_photos_delete on storage.objects';
  execute $policy$
    create policy reward_photos_read on storage.objects for select to authenticated
    using (
      bucket_id = 'reward-photos'
      and (
        (storage.foldername(name))[1] = (select auth.uid())::text
        or public.reward_photo_readable(name)
      )
    )
  $policy$;
  execute $policy$
    create policy reward_photos_insert on storage.objects for insert to authenticated
    with check (
      bucket_id = 'reward-photos'
      and (storage.foldername(name))[1] = (select auth.uid())::text
      and name ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}\.(jpg|png|webp)$'
      and exists (
        select 1 from public.companion_bonds b
        where b.status = 'active' and (select auth.uid()) in (b.inviter_id, b.companion_id)
      )
    )
  $policy$;
  execute $policy$
    create policy reward_photos_delete on storage.objects for delete to authenticated
    using (
      bucket_id = 'reward-photos'
      and (storage.foldername(name))[1] = (select auth.uid())::text
    )
  $policy$;
end
$bucket$;

-- Shared check for a photo path an author wants to attach.
create function public._reward_photo_check(p_path text)
returns table(photo_type text, photo_bytes integer)
language plpgsql
security definer
set search_path = ''
as $$
declare
  u uuid := auth.uid();
  v_type text;
  v_bytes integer;
  v_found boolean := false;
begin
  if u is null then raise exception 'Sign-in required'; end if;
  if p_path is null or p_path !~ '^[0-9a-f-]{36}/[0-9a-f-]{36}\.(jpg|png|webp)$'
     or split_part(p_path, '/', 1) <> u::text then
    raise exception 'Invalid photo';
  end if;
  if to_regclass('storage.objects') is not null then
    execute $q$select true, metadata->>'mimetype', (metadata->>'size')::integer
               from storage.objects where bucket_id = 'reward-photos' and name = $1$q$
      into v_found, v_type, v_bytes using p_path;
    if not coalesce(v_found, false) then raise exception 'Photo not found'; end if;
  end if;
  if v_type is null or v_type not in ('image/jpeg', 'image/png', 'image/webp') then
    v_type := case right(p_path, 4) when '.png' then 'image/png' when 'webp' then 'image/webp' else 'image/jpeg' end;
  end if;
  if exists (select 1 from public.companion_rewards where photo_path = p_path) then
    raise exception 'Photo already used';
  end if;
  return query select v_type, v_bytes;
end $$;
revoke all on function public._reward_photo_check(text) from public, anon, authenticated;

create function public._reward_photo_trash(p_path text, p_author uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.companion_reward_photo_trash(path, author_id) values (p_path, p_author)
  on conflict (path) do nothing
$$;
revoke all on function public._reward_photo_trash(text, uuid) from public, anon, authenticated;

drop function public.companion_send_quest_v2(text, text, date, text, text, text, uuid);
create function public.companion_send_quest_v2(
  p_title text, p_description text, p_due date, p_cadence text,
  p_card_key text default null, p_reward_text text default null, p_draft uuid default null,
  p_photo_path text default null
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  placed jsonb;
  v_id uuid;
  v_reward uuid;
  v_type text;
  v_bytes integer;
begin
  if auth.uid() is null then raise exception 'Sign-in required'; end if;
  if p_card_key is not null and char_length(p_card_key) > 8 then raise exception 'Invalid card'; end if;
  if p_photo_path is not null then
    select c.photo_type, c.photo_bytes into v_type, v_bytes from public._reward_photo_check(p_photo_path) c;
  end if;
  placed := public.companion_send_quest(p_title, p_description, p_due, null, p_cadence);
  v_id := (placed->>'questId')::uuid;
  update public.companion_quests set deck_card = p_card_key where id = v_id;
  if nullif(btrim(coalesce(p_reward_text, '')), '') is not null or p_photo_path is not null then
    insert into public.companion_rewards(bond_id, author_id, quest_id, body, photo_path, photo_type, photo_bytes)
    select bond_id, from_user, id, coalesce(btrim(p_reward_text), ''), p_photo_path, v_type, v_bytes
    from public.companion_quests where id = v_id
    returning id into v_reward;
  end if;
  if p_draft is not null then
    delete from public.companion_quest_drafts where id = p_draft and author_id = auth.uid();
  end if;
  return placed || jsonb_build_object('rewardId', v_reward);
end $$;
revoke all on function public.companion_send_quest_v2(text, text, date, text, text, text, uuid, text) from public, anon;
grant execute on function public.companion_send_quest_v2(text, text, date, text, text, text, uuid, text) to authenticated;

-- Replace, add, or remove the photo on a reward that is still hidden.
create function public.companion_reward_photo_set(p_reward uuid, p_path text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  u uuid := auth.uid();
  r public.companion_rewards%rowtype;
  v_type text;
  v_bytes integer;
begin
  if u is null then raise exception 'Sign-in required'; end if;
  select * into r from public.companion_rewards where id = p_reward and author_id = u and status = 'offered' for update;
  if not found then raise exception 'Reward cannot be changed'; end if;
  if p_path is null then
    if char_length(btrim(r.body)) < 1 then raise exception 'Add words or keep the photo'; end if;
    if r.photo_path is not null then perform public._reward_photo_trash(r.photo_path, u); end if;
    update public.companion_rewards set photo_path = null, photo_type = null, photo_bytes = null where id = r.id;
    return;
  end if;
  select c.photo_type, c.photo_bytes into v_type, v_bytes from public._reward_photo_check(p_path) c;
  if r.photo_path is not null then perform public._reward_photo_trash(r.photo_path, u); end if;
  update public.companion_rewards
    set photo_path = p_path, photo_type = v_type, photo_bytes = v_bytes
    where id = r.id;
end $$;
revoke all on function public.companion_reward_photo_set(uuid, text) from public, anon;
grant execute on function public.companion_reward_photo_set(uuid, text) to authenticated;

create or replace function public.companion_reward_withdraw(p_id uuid)
returns void language plpgsql security definer set search_path = ''
as $$
declare r public.companion_rewards%rowtype;
begin
  if auth.uid() is null then raise exception 'Sign-in required'; end if;
  select * into r from public.companion_rewards where id = p_id and author_id = auth.uid() and status = 'offered' for update;
  if not found then raise exception 'Reward cannot be withdrawn'; end if;
  if r.photo_path is not null then perform public._reward_photo_trash(r.photo_path, r.author_id); end if;
  update public.companion_rewards
    set status = 'withdrawn', withdrawn_at = pg_catalog.now(),
        body = case when char_length(btrim(body)) < 1 then 'Photo withdrawn' else body end,
        photo_path = null, photo_type = null, photo_bytes = null
    where id = r.id;
end $$;

-- A deleted quest takes its reward photo with it.
create function public.companion_reward_photo_on_quest_delete()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public._reward_photo_trash(r.photo_path, r.author_id)
    from public.companion_rewards r where r.quest_id = old.id and r.photo_path is not null;
  update public.companion_rewards
    set photo_path = null, photo_type = null, photo_bytes = null,
        body = case when char_length(btrim(body)) < 1 then 'Photo removed' else body end,
        status = case when status = 'offered' then 'withdrawn' else status end,
        withdrawn_at = case when status = 'offered' then pg_catalog.now() else withdrawn_at end
    where quest_id = old.id and (photo_path is not null or status = 'offered');
  return old;
end $$;
create trigger companion_reward_photo_quest_delete
  before delete on public.companion_quests
  for each row execute function public.companion_reward_photo_on_quest_delete();

create function public.companion_reward_photo_on_delete()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if old.photo_path is not null then perform public._reward_photo_trash(old.photo_path, old.author_id); end if;
  return old;
end $$;
create trigger companion_reward_photo_row_delete
  before delete on public.companion_rewards
  for each row execute function public.companion_reward_photo_on_delete();

-- Files the caller should delete from Storage: queued removals plus uploads that never got attached.
create function public.companion_reward_photo_sweep()
returns text[]
language plpgsql
security definer
set search_path = ''
as $$
declare
  u uuid := auth.uid();
  v_paths text[];
  v_orphans text[] := '{}';
begin
  if u is null then raise exception 'Sign-in required'; end if;
  with gone as (
    delete from public.companion_reward_photo_trash where author_id = u returning path
  ) select coalesce(array_agg(path), '{}') into v_paths from gone;
  if to_regclass('storage.objects') is not null then
    execute $q$
      select coalesce(array_agg(o.name), '{}') from storage.objects o
      where o.bucket_id = 'reward-photos'
        and (storage.foldername(o.name))[1] = $1::text
        and o.created_at < pg_catalog.now() - interval '15 minutes'
        and not exists (select 1 from public.companion_rewards r where r.photo_path = o.name)
    $q$ into v_orphans using u;
  end if;
  return (select coalesce(array_agg(distinct p), '{}') from unnest(v_paths || v_orphans) p);
end $$;
revoke all on function public.companion_reward_photo_sweep() from public, anon;
grant execute on function public.companion_reward_photo_sweep() to authenticated;

-- The path is only handed back to the author, or to the recipient once the quest is finished.
create function public.companion_reward_photo_path(p_reward uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select r.photo_path
  from public.companion_rewards r
  left join public.companion_quests q on q.id = r.quest_id
  where r.id = p_reward
    and r.photo_path is not null
    and (
      r.author_id = (select auth.uid())
      or (q.to_user = (select auth.uid()) and r.status in ('earned', 'fulfilled'))
    )
$$;
revoke all on function public.companion_reward_photo_path(uuid) from public, anon;
grant execute on function public.companion_reward_photo_path(uuid) to authenticated;

-- What the recipient may know about the reward on one quest. Locked rewards say nothing but "locked".
create function public.companion_reward_for_instance(p_instance uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((
    select case
      when r.status = 'offered' then jsonb_build_object('state', 'locked')
      else jsonb_build_object('state', r.status, 'id', r.id, 'body', r.body, 'hasPhoto', r.photo_path is not null,
        'earnedAt', r.earned_at)
    end
    from public.companion_quests q
    join public.companion_rewards r on r.quest_id = q.id
    where q.instance_id = p_instance and q.to_user = (select auth.uid()) and r.status <> 'withdrawn'
    order by r.created_at desc
    limit 1
  ), jsonb_build_object('state', 'none'))
$$;
revoke all on function public.companion_reward_for_instance(uuid) from public, anon;
grant execute on function public.companion_reward_for_instance(uuid) to authenticated;

create or replace function public.companion_my_rewards()
returns jsonb language sql stable security definer set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', r.id, 'questTitle', q.title, 'body', r.body, 'status', r.status, 'earnedAt', r.earned_at, 'fulfilledAt', r.fulfilled_at,
    'hasPhoto', r.photo_path is not null
  ) order by r.earned_at desc nulls last), '[]'::jsonb)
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
    'rewards', coalesce((select jsonb_agg(jsonb_build_object('id', r.id, 'questId', r.quest_id, 'questTitle', q.title, 'body', r.body, 'status', r.status, 'earnedAt', r.earned_at, 'fulfilledAt', r.fulfilled_at, 'hasPhoto', r.photo_path is not null) order by r.created_at) from public.companion_rewards r left join public.companion_quests q on q.id = r.quest_id where r.author_id = u), '[]'::jsonb)
  );
end $$;
