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

notify pgrst, 'reload schema';
