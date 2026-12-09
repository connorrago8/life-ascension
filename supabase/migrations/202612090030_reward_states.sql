-- TEST only. One call gives the recipient the state of every secret reward on their quests.
-- A locked reward is only an instance id and the word "locked": no words, id, photo flag or title.
-- Reverse with supabase/rollbacks/202612090030_reward_states_down.sql.

create function public.companion_my_reward_states()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(jsonb_agg(
    case when x.status = 'offered'
      then jsonb_build_object('instanceId', x.instance_id, 'state', 'locked')
      else jsonb_build_object('instanceId', x.instance_id, 'state', x.status, 'id', x.id, 'body', x.body,
        'hasPhoto', x.photo_path is not null, 'earnedAt', x.earned_at, 'questTitle', x.title)
    end
  ), '[]'::jsonb)
  from (
    select r.id, r.status, r.body, r.photo_path, r.earned_at, q.instance_id, q.title
    from public.companion_rewards r
    join public.companion_quests q on q.id = r.quest_id
    where q.to_user = (select auth.uid()) and q.instance_id is not null and r.status <> 'withdrawn'
    order by r.created_at desc
    limit 100
  ) x
$$;
revoke all on function public.companion_my_reward_states() from public, anon;
grant execute on function public.companion_my_reward_states() to authenticated;
