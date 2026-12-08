-- Hidden photo reward smoke. Disposable database, or a TEST transaction that is rolled back.
-- Storage assertions run only when the Storage schema exists.
\set ON_ERROR_STOP on

do $$
declare
  izzy uuid := '00000000-0000-0000-0000-00000000fa01';
  connor uuid := '00000000-0000-0000-0000-00000000fa02';
  solo uuid := '00000000-0000-0000-0000-00000000fa03';
  has_storage boolean := to_regclass('storage.objects') is not null;
  p1 text := izzy::text || '/aaaaaaaa-0000-4000-8000-000000000001.jpg';
  p2 text := izzy::text || '/aaaaaaaa-0000-4000-8000-000000000002.jpg';
  p3 text := izzy::text || '/aaaaaaaa-0000-4000-8000-000000000003.png';
  p4 text := izzy::text || '/aaaaaaaa-0000-4000-8000-000000000004.jpg';
  placed jsonb;
  reward uuid;
  reward2 uuid;
  seen jsonb;
  n integer;
  swept text[];
  xp_before integer;
  cxp_before integer;
begin
  insert into auth.users(id) values (izzy), (connor), (solo);
  insert into public.companion_bonds(inviter_id, companion_id, status, token_hash, expires_at, accepted_at)
  values (connor, izzy, 'active', 'reward-photo-fa01', now() + interval '2 days', now());
  select count(*) into xp_before from public.xp_ledger;
  select count(*) into cxp_before from public.companion_xp_ledger;

  if has_storage then
    insert into storage.objects(bucket_id, name, owner, metadata)
    values ('reward-photos', p1, izzy, '{"mimetype":"image/jpeg","size":1234}'),
           ('reward-photos', p2, izzy, '{"mimetype":"image/jpeg","size":2345}'),
           ('reward-photos', p3, izzy, '{"mimetype":"image/png","size":3456}');
  end if;

  -- A path that was never uploaded, or belongs to someone else, is refused.
  perform set_config('request.jwt.claim.sub', izzy::text, true);
  execute 'set local role authenticated';
  if has_storage then
    begin
      perform public.companion_send_quest_v2('Ghost', null, current_date, 'daily', null, null, null, izzy::text || '/aaaaaaaa-0000-4000-8000-0000000000ff.jpg');
      raise exception 'missing file accepted';
    exception when others then
      if sqlerrm <> 'Photo not found' then raise; end if;
    end;
  end if;
  begin
    perform public.companion_send_quest_v2('Theirs', null, current_date, 'daily', null, null, null, connor::text || '/aaaaaaaa-0000-4000-8000-000000000001.jpg');
    raise exception 'foreign folder accepted';
  exception when others then
    if sqlerrm <> 'Invalid photo' then raise; end if;
  end;

  -- Photo only reward (no words).
  placed := public.companion_send_quest_v2('Take out the recycling', 'Can you handle this one for us?', current_date, 'daily', 'D01', null, null, p1);
  execute 'reset role';
  reward := (placed->>'rewardId')::uuid;
  assert reward is not null, 'photo-only reward created';
  assert (select photo_path from public.companion_rewards where id = reward) = p1;
  assert (select body from public.companion_rewards where id = reward) = '', 'no words needed';

  -- The same file cannot back two rewards.
  perform set_config('request.jwt.claim.sub', izzy::text, true);
  execute 'set local role authenticated';
  begin
    perform public.companion_send_quest_v2('Again', null, current_date, 'daily', null, null, null, p1);
    raise exception 'file reused';
  exception when others then
    if sqlerrm <> 'Photo already used' then raise; end if;
  end;
  assert public.companion_reward_photo_path(reward) = p1, 'author can resolve own file';
  if has_storage then
    assert (select count(*) from storage.objects where bucket_id = 'reward-photos') = 3, 'author reads own uploads';
  end if;
  execute 'reset role';

  -- Recipient before completion: a generic locked marker and no file.
  perform set_config('request.jwt.claim.sub', connor::text, true);
  execute 'set local role authenticated';
  assert public.companion_reward_for_instance((placed->>'instanceId')::uuid) = '{"state":"locked"}'::jsonb, 'locked card only';
  assert public.companion_reward_photo_path(reward) is null, 'no path before completion';
  assert public.companion_my_reward_states() = jsonb_build_array(jsonb_build_object('instanceId', placed->>'instanceId', 'state', 'locked')), 'states say only locked: ' || public.companion_my_reward_states()::text;
  assert not public.reward_photo_readable(p1), 'not readable before completion';
  assert public.companion_my_rewards() = '[]'::jsonb, 'nothing earned';
  assert position(p1 in public.companion_state()::text) = 0, 'board hides the path';
  assert (select count(*) from public.companion_rewards) = 0, 'recipient cannot read reward rows';
  if has_storage then
    assert (select count(*) from storage.objects where bucket_id = 'reward-photos') = 0, 'recipient sees no file';
    begin
      insert into storage.objects(bucket_id, name, owner) values ('reward-photos', izzy::text || '/aaaaaaaa-0000-4000-8000-0000000000aa.jpg', connor);
      raise exception 'recipient wrote into the uploader folder';
    exception when insufficient_privilege then null;
    end;
  end if;
  begin
    perform public.companion_reward_photo_set(reward, null);
    raise exception 'recipient edited';
  exception when others then
    if sqlerrm <> 'Reward cannot be changed' then raise; end if;
  end;
  execute 'reset role';

  -- An outsider never reads anything.
  perform set_config('request.jwt.claim.sub', solo::text, true);
  execute 'set local role authenticated';
  assert public.companion_reward_for_instance((placed->>'instanceId')::uuid) = '{"state":"none"}'::jsonb;
  assert public.companion_reward_photo_path(reward) is null;
  assert not public.reward_photo_readable(p1);
  assert public.companion_my_reward_states() = '[]'::jsonb, 'outsider has no reward states';
  if has_storage then
    assert (select count(*) from storage.objects where bucket_id = 'reward-photos') = 0, 'outsider sees no file';
    begin
      insert into storage.objects(bucket_id, name, owner) values ('reward-photos', solo::text || '/aaaaaaaa-0000-4000-8000-0000000000bb.jpg', solo);
      raise exception 'outsider without a bond uploaded';
    exception when insufficient_privilege then null;
    end;
  end if;
  assert public.companion_reward_photo_sweep() = '{}', 'outsider sweeps nothing';
  execute 'reset role';

  -- Completion opens the gift to the recipient only.
  update public.quest_instances set status = 'completed', completed_at = now() where id = (placed->>'instanceId')::uuid;
  update public.companion_quests set status = 'completed', completed_at = now() where id = (placed->>'questId')::uuid;
  assert (select status from public.companion_rewards where id = reward) = 'earned';

  perform set_config('request.jwt.claim.sub', connor::text, true);
  execute 'set local role authenticated';
  seen := public.companion_reward_for_instance((placed->>'instanceId')::uuid);
  assert seen->>'state' = 'earned' and (seen->>'hasPhoto')::boolean, seen::text;
  assert public.companion_reward_photo_path(reward) = p1, 'path after completion';
  assert (public.companion_my_reward_states()->0->>'state') = 'earned' and (public.companion_my_reward_states()->0->>'hasPhoto')::boolean, 'states open after completion';
  assert public.reward_photo_readable(p1);
  assert (public.companion_my_rewards()->0->>'hasPhoto')::boolean;
  if has_storage then
    assert (select count(*) from storage.objects where bucket_id = 'reward-photos') = 1, 'recipient reads exactly the linked file';
    assert (select count(*) from storage.objects where bucket_id = 'reward-photos' and name = p2) = 0, 'unlinked file stays hidden';
  end if;
  execute 'reset role';

  perform set_config('request.jwt.claim.sub', solo::text, true);
  execute 'set local role authenticated';
  assert public.companion_reward_photo_path(reward) is null, 'outsider still blocked after completion';
  assert not public.reward_photo_readable(p1);
  if has_storage then
    assert (select count(*) from storage.objects where bucket_id = 'reward-photos') = 0, 'outsider still blind after completion';
  end if;
  execute 'reset role';

  -- Replace and remove on a hidden reward; the old file is queued for deletion.
  perform set_config('request.jwt.claim.sub', izzy::text, true);
  execute 'set local role authenticated';
  placed := public.companion_send_quest_v2('Water the plants', null, current_date, 'daily', null, 'a hug', null, p2);
  reward2 := (placed->>'rewardId')::uuid;
  perform public.companion_reward_photo_set(reward2, p3);
  execute 'reset role';
  assert (select photo_path from public.companion_rewards where id = reward2) = p3, 'replaced';
  assert (select photo_type from public.companion_rewards where id = reward2) = 'image/png', 'type follows the new file';
  assert exists (select 1 from public.companion_reward_photo_trash where path = p2), 'old file queued';
  perform set_config('request.jwt.claim.sub', izzy::text, true);
  execute 'set local role authenticated';
  perform public.companion_reward_photo_set(reward2, null);
  assert (select photo_path from public.companion_rewards where id = reward2) is null, 'photo removed, words stay';
  swept := public.companion_reward_photo_sweep();
  assert p2 = any(swept) and p3 = any(swept), swept::text;
  assert not (p2 = any(public.companion_reward_photo_sweep())), 'queue drained';
  execute 'reset role';

  -- Withdrawing a photo-only reward queues the file; the reward cannot be left empty.
  if has_storage then
    insert into storage.objects(bucket_id, name, owner, metadata)
    values ('reward-photos', p4, izzy, '{"mimetype":"image/jpeg","size":99}');
  end if;
  perform set_config('request.jwt.claim.sub', izzy::text, true);
  execute 'set local role authenticated';
  placed := public.companion_send_quest_v2('Read together', null, current_date, 'daily', null, null, null, p4);
  reward2 := (placed->>'rewardId')::uuid;
  begin
    perform public.companion_reward_photo_set(reward2, null);
    raise exception 'emptied reward';
  exception when others then
    if sqlerrm <> 'Add words or keep the photo' then raise; end if;
  end;
  perform public.companion_reward_withdraw(reward2);
  execute 'reset role';
  assert (select status from public.companion_rewards where id = reward2) = 'withdrawn';
  assert (select photo_path from public.companion_rewards where id = reward2) is null;
  assert exists (select 1 from public.companion_reward_photo_trash where path = p4), 'withdrawn file queued';

  -- Deleting the quest queues the file too.
  if has_storage then
    insert into storage.objects(bucket_id, name, owner, metadata)
    values ('reward-photos', izzy::text || '/aaaaaaaa-0000-4000-8000-000000000005.jpg', izzy, '{"mimetype":"image/jpeg","size":5}');
  end if;
  perform set_config('request.jwt.claim.sub', izzy::text, true);
  execute 'set local role authenticated';
  placed := public.companion_send_quest_v2('Bring snacks', null, current_date, 'daily', null, null, null, izzy::text || '/aaaaaaaa-0000-4000-8000-000000000005.jpg');
  execute 'reset role';
  delete from public.companion_quests where id = (placed->>'questId')::uuid;
  assert exists (select 1 from public.companion_reward_photo_trash where path = izzy::text || '/aaaaaaaa-0000-4000-8000-000000000005.jpg'), 'deleted quest queues file';
  assert not exists (select 1 from public.companion_rewards where photo_path = izzy::text || '/aaaaaaaa-0000-4000-8000-000000000005.jpg');

  -- Text-only rewards behave as before and look the same to the recipient while locked.
  perform set_config('request.jwt.claim.sub', izzy::text, true);
  execute 'set local role authenticated';
  placed := public.companion_send_quest_v2('Pick a movie', null, current_date, 'daily', null, 'popcorn', null, null);
  execute 'reset role';
  perform set_config('request.jwt.claim.sub', connor::text, true);
  execute 'set local role authenticated';
  assert public.companion_reward_for_instance((placed->>'instanceId')::uuid) = '{"state":"locked"}'::jsonb, 'text and photo look identical while locked';
  execute 'reset role';

  assert (select count(*) from public.companion_xp_ledger) = cxp_before, 'no companion xp';
  assert (select count(*) from public.xp_ledger) = xp_before, 'no xp';
end $$;

select 'reward photo smoke passed' as result;
