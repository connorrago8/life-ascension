import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { SEASON_QUESTS } from '../lib/seasonEvents.ts';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');

test('the twelve couple season rows are prompts and do not pay couple XP', () => {
  const couple = SEASON_QUESTS.filter((quest) => quest.role === 'couple');
  assert.equal(couple.length, 12);
  assert.equal(new Set(couple.map((quest) => quest.eventKey)).size, 12);
  for (const quest of couple) {
    assert.equal(quest.flavor, 'Make one memory together.');
    assert.ok(quest.title.length > 0);
  }
  const sql = read('supabase/migrations/202612060060_season_event_cosmetics.sql');
  const sync = sql.slice(sql.indexOf('function public._season_event_sync'), sql.indexOf('function public.season_event_sync'));
  assert.match(sync, /q\.role = 'couple'/);
  assert.doesNotMatch(sync, /couple_quest_mark|_award_personal_quest_xp|insert into public\.xp_ledger|insert into public\.companion_xp_ledger/);
});
