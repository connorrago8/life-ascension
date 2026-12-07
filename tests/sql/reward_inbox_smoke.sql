-- Secret reward inbox. Disposable database only.
\set ON_ERROR_STOP on

do $$
declare
  izzy uuid := '00000000-0000-0000-0000-00000000f831';
  connor uuid := '00000000-0000-0000-0000-00000000f832';
  stranger uuid := '00000000-0000-0000-0000-00000000f833';
  placed jsonb;
  reward uuid;
  xp_before integer;
  cxp_before integer;
  activities integer;
begin
  insert into auth.users(id) values (izzy), (connor), (stranger);
  insert into public.companion_bonds(inviter_id, companion_id, status, token_hash, expires_at, accepted_at)
  values (connor, izzy, 'active', 'reward-f831', now() + interval '2 days', now());
  select count(*) into xp_before from public.xp_ledger;
  select count(*) into cxp_before from public.companion_xp_ledger;
  select count(*) into activities from public.companion_activities;

  perform set_config('request.jwt.claim.sub', izzy::text, true);
  execute 'set local role authenticated';
  placed := public.companion_send_quest_v2('Take out the recycling', 'Can you handle this one for us?', current_date, 'daily', 'D01', 'a handwritten note', null);
  execute 'reset role';
  assert placed->>'status' = 'accepted', placed::text;
  assert placed->>'instanceId' is not null, 'on the board';
  reward := (placed->>'rewardId')::uuid;
  assert (select status from public.companion_rewards where id = reward) = 'offered';
  assert (select reward_text from public.companion_quests where id = (placed->>'questId')::uuid) is null;

  perform set_config('request.jwt.claim.sub', izzy::text, true);
  execute 'set local role authenticated';
  perform public.companion_send_quest('Bring a snack', null, current_date, 'cookies', 'daily');
  execute 'reset role';
  assert not exists (select 1 from public.companion_quests where title = 'Bring a snack' and reward_text is not null);

  perform set_config('request.jwt.claim.sub', connor::text, true);
  execute 'set local role authenticated';
  assert (select count(*) from public.companion_rewards) = 0, 'connor cannot read offered rows';
  assert public.companion_my_rewards() = '[]'::jsonb, 'nothing earned yet';
  assert position('handwritten' in public.companion_state()::text) = 0, 'board hides the reward';
  assert position('cookies' in public.companion_state()::text) = 0, 'legacy reward is hidden';
  execute 'reset role';

  update public.quest_instances set status = 'completed', completed_at = now()
  where id = (placed->>'instanceId')::uuid;
  update public.companion_quests set status = 'completed', completed_at = now()
  where id = (placed->>'questId')::uuid;
  assert (select status from public.companion_rewards where id = reward) = 'earned';

  perform set_config('request.jwt.claim.sub', connor::text, true);
  execute 'set local role authenticated';
  assert public.companion_my_rewards()->0->>'body' = 'a handwritten note';
  begin
    perform public.companion_reward_fulfill(reward);
    raise exception 'connor fulfilled';
  exception when others then
    if sqlerrm <> 'Reward cannot be given' then raise; end if;
  end;
  execute 'reset role';

  perform set_config('request.jwt.claim.sub', izzy::text, true);
  execute 'set local role authenticated';
  begin
    perform public.companion_reward_withdraw(reward);
    raise exception 'withdrew earned';
  exception when others then
    if sqlerrm <> 'Reward cannot be withdrawn' then raise; end if;
  end;
  perform public.companion_reward_fulfill(reward);
  assert (select status from public.companion_rewards where id = reward) = 'fulfilled';
  execute 'reset role';

  assert (select count(*) from public.companion_xp_ledger) = cxp_before, 'no companion xp';
  assert (select count(*) from public.companion_activities) = activities, 'no activity';
end $$;

\ir ../../supabase/seeds/test_izzy_sheet_drafts.sql
\ir ../../supabase/seeds/test_izzy_sheet_drafts.sql

do $$ begin
  assert (select count(*) from public.companion_quests where title = 'Vacuum') = 0, 'seed sends nothing';
  assert (select count(*) from public.companion_quest_drafts where title = 'Vacuum') >= 1, 'seed inserts drafts';
end $$;

\ir ../../supabase/rollbacks/202612060080_izzy_reward_inbox_down.sql
\ir ../../supabase/migrations/202612060080_izzy_reward_inbox.sql
\ir ../../supabase/rollbacks/202612060080_izzy_reward_inbox_down.sql

select 'reward inbox smoke passed' as result;
