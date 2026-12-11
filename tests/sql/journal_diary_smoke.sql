-- Private journal diary: owner-only rows, no companion or solo access, XP rows survive an entry delete.
-- Disposable database only.
\set ON_ERROR_STOP on

do $$
declare
  connor uuid := '00000000-0000-0000-0000-00000000f921';
  izzy uuid := '00000000-0000-0000-0000-00000000f922';
  solo uuid := '00000000-0000-0000-0000-00000000f923';
  e1 uuid;
  e2 uuid;
  r jsonb;
  n integer;
begin
  insert into auth.users(id) values (connor), (izzy), (solo);
  insert into public.companion_bonds(inviter_id, companion_id, status, token_hash, expires_at, accepted_at)
  values (connor, izzy, 'active', 'journal-f921', now() + interval '2 days', now());

  -- Connor writes two entries on the same game day.
  perform set_config('request.jwt.claim.sub', connor::text, true);
  execute 'set local role authenticated';
  r := public.journal_entry_save('First entry, I need to call the bank tomorrow.');
  e1 := (r->>'id')::uuid;
  assert (r->>'game_day')::date = public.quest_today(), 'entry uses the 5 AM game day';
  e2 := (public.journal_entry_save('Second entry the same day.')->>'id')::uuid;
  assert e1 <> e2, 'two entries are two rows';
  assert (public.journal_entry_save('Second entry the same day.')->>'id')::uuid = e2, 'a double tap returns the saved entry';
  assert (select count(*) from public.journal_entries) = 2, 'owner reads own entries';
  assert jsonb_array_length((public.journal_diary()->'days'->0->'entries')) = 2, 'diary groups both entries in one day';
  begin
    insert into public.journal_entries(owner_id, game_day, body) values (connor, public.quest_today(), 'direct');
    raise exception 'direct insert allowed';
  exception when insufficient_privilege then null; end;
  begin
    perform public.journal_entry_save('   ');
    raise exception 'blank entry saved';
  exception when others then
    if sqlerrm <> 'Invalid entry' then raise; end if;
  end;

  -- The completion and assignment rows are written by the RPCs; seed them as the table owner here.
  execute 'reset role';
  insert into public.journal_completions(owner_id, entry_id, game_day, quest_title, due_date, xp_awarded)
  values (connor, e1, public.quest_today(), 'Seeded quest', public.quest_today(), 10);
  insert into public.journal_assignments(owner_id, entry_id, game_day, kind, title)
  values (connor, e1, public.quest_today(), 'self', 'Call the bank');

  -- Izzy (bonded) and the solo account read zero rows and cannot touch Connor's entries.
  foreach n in array array[1, 2] loop
    perform set_config('request.jwt.claim.sub', (case n when 1 then izzy else solo end)::text, true);
    execute 'set local role authenticated';
    assert (select count(*) from public.journal_entries) = 0, 'entries hidden ' || n;
    assert (select count(*) from public.journal_completions) = 0, 'completions hidden ' || n;
    assert (select count(*) from public.journal_assignments) = 0, 'assignments hidden ' || n;
    assert (select count(*) from public.journal_entries where owner_id = connor) = 0, 'filtering by owner still hidden ' || n;
    assert jsonb_array_length(public.journal_diary()->'days') = 0, 'diary rpc empty ' || n;
    begin
      insert into public.journal_entries(owner_id, game_day, body) values (connor, public.quest_today(), 'forged');
      raise exception 'forged insert allowed';
    exception when insufficient_privilege then null; end;
    begin
      perform public.journal_entry_update(e1, 'tamper');
      raise exception 'foreign update allowed';
    exception when others then
      if sqlerrm <> 'Entry not found' then raise; end if;
    end;
    assert public.journal_entry_delete(e1) = false, 'foreign delete is a no-op';
    begin
      perform public.journal_entry_assign_self(e1, 'Hijack', 'personal_growth', public.quest_today());
      raise exception 'foreign assign allowed';
    exception when others then
      if sqlerrm <> 'Entry not found' then raise; end if;
    end;
    execute 'reset role';
  end loop;
  assert (select body from public.journal_entries where id = e1) like 'First entry%', 'entry unchanged';

  -- A solo account has no partner, so a partner assignment is refused.
  perform set_config('request.jwt.claim.sub', solo::text, true);
  execute 'set local role authenticated';
  e1 := (public.journal_entry_save('Izzy should book dinner.')->>'id')::uuid;
  begin
    perform public.journal_entry_assign_partner(e1, 'Book dinner', public.quest_today());
    raise exception 'solo partner assignment allowed';
  exception when others then
    if sqlerrm <> 'Companion connection required' then raise; end if;
  end;
  execute 'reset role';

  -- Deleting an entry keeps the XP and quest records for the day; only the words go.
  perform set_config('request.jwt.claim.sub', connor::text, true);
  execute 'set local role authenticated';
  e1 := (select id from public.journal_entries where body like 'First entry%');
  assert public.journal_entry_delete(e1) = true, 'owner delete';
  assert (select count(*) from public.journal_entries) = 1, 'one entry left';
  assert (select count(*) from public.journal_completions where entry_id is null and xp_awarded = 10) = 1, 'completion kept with no entry';
  assert (select count(*) from public.journal_assignments where entry_id is null and title = 'Call the bank') = 1, 'assignment kept with no entry';
  r := public.journal_diary();
  assert jsonb_array_length(r->'days'->0->'completions') = 1 and jsonb_array_length(r->'days'->0->'entries') = 1, r::text;
  execute 'reset role';
end $$;
