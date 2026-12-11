-- Reverse the secret inbox and restore the goal-count rewards table name.

drop trigger if exists companion_reward_earn on public.companion_quests;
drop trigger if exists companion_reward_redirect on public.companion_quests;
drop function if exists public.companion_reward_earn();
drop function if exists public.companion_reward_redirect();
drop function if exists public.companion_my_rewards();
drop function if exists public.companion_reward_withdraw(uuid);
drop function if exists public.companion_reward_fulfill(uuid);
drop function if exists public.companion_inbox();
drop function if exists public.companion_draft_delete(uuid);
drop function if exists public.companion_draft_save(uuid, text, text, date, text, text);
drop function if exists public.companion_send_quest_v2(text, text, date, text, text, text, uuid);

update public.companion_quests q
set reward_text = r.body
from public.companion_rewards r
where r.quest_id = q.id;

drop table if exists public.companion_quest_drafts;
drop table if exists public.companion_rewards;
alter table public.companion_quests drop column if exists deck_card;

alter table public.companion_goal_rewards rename to companion_rewards;

do $$
declare def text;
begin
  def := pg_get_functiondef('public.companion_set_reward(text, integer)'::regprocedure);
  def := replace(def, 'public.companion_goal_rewards', 'public.companion_rewards');
  execute def;
  def := pg_get_functiondef('public.companion_state()'::regprocedure);
  def := replace(def, 'public.companion_goal_rewards', 'public.companion_rewards');
  execute def;
end $$;
