-- Run on disposable TEST after the reward identity migration.
begin;
do $$
declare
  connor uuid := gen_random_uuid();
  izzy uuid := gen_random_uuid();
  first_quest jsonb;
  second_quest jsonb;
  rewards jsonb;
begin
  insert into auth.users(id) values (connor), (izzy);
  insert into public.companion_bonds(inviter_id, companion_id, status, token_hash, expires_at)
  values (connor, izzy, 'active', gen_random_uuid()::text, now() + interval '1 day');

  perform set_config('request.jwt.claim.sub', izzy::text, true);
  first_quest := public.companion_send_quest_v2(
    'Repeat this quest', null, public.quest_today(), 'daily', null, 'First reward', null, null
  );
  second_quest := public.companion_send_quest_v2(
    'Repeat this quest', null, public.quest_today() + 1, 'daily', null, 'Second reward', null, null
  );
  assert first_quest->>'questId' <> second_quest->>'questId';

  update public.companion_quests set status = 'completed', completed_at = now()
  where id = (first_quest->>'questId')::uuid;

  perform set_config('request.jwt.claim.sub', connor::text, true);
  rewards := public.companion_my_rewards();
  assert jsonb_array_length(rewards) = 1, 'Second reward is still secret';
  assert rewards->0->>'questId' = first_quest->>'questId';
  assert rewards->0->>'body' = 'First reward';

  update public.companion_quests set status = 'completed', completed_at = now()
  where id = (second_quest->>'questId')::uuid;
  rewards := public.companion_my_rewards();

  assert jsonb_array_length(rewards) = 2;
  assert rewards @> jsonb_build_array(jsonb_build_object(
    'questId', first_quest->>'questId', 'questTitle', 'Repeat this quest', 'body', 'First reward'
  ));
  assert rewards @> jsonb_build_array(jsonb_build_object(
    'questId', second_quest->>'questId', 'questTitle', 'Repeat this quest', 'body', 'Second reward'
  ));
end
$$;
rollback;
