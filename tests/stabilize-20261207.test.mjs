import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { paydayOpen } from '../lib/ascension/payday.ts';

test('payday checks stay open on payday and the next 2 game days only', () => {
  assert.equal(paydayOpen('2026-12-03', '2026-12-03'), true);
  assert.equal(paydayOpen('2026-12-03', '2026-12-05'), true);
  assert.equal(paydayOpen('2026-12-03', '2026-12-06'), false);
  assert.equal(paydayOpen('2026-12-17', '2026-12-07'), false);
});

test('quest board offers New quest to the owner through create_scheduled_quest', () => {
  const page = readFileSync('app/(app)/quests/page.tsx', 'utf8');
  const form = readFileSync('components/quests/NewQuestForm.tsx', 'utf8');
  assert.match(page, /<NewQuestForm \/>/);
  assert.match(form, /rpc\('create_scheduled_quest'/);
  assert.match(form, /role\.mode !== 'adventurer'/);
});

test('both partners can send a quest; Izzy has a reachable deck and secret reward inbox', () => {
  const hub = readFileSync('app/(app)/companion/page.tsx', 'utf8');
  assert.match(hub, /board\?\.bond\?\.status === 'active' && \(\n\s+<details className="together-disclosure"><summary>Send \{sendTo\} a quest/);
  const deck = readFileSync('app/(app)/izzy/quests/page.tsx', 'utf8');
  assert.match(deck, /rpc\('companion_send_quest_v2'/);
  assert.match(deck, /rpc\('companion_inbox'\)/);
  assert.doesNotMatch(readFileSync('next.config.ts', 'utf8'), /source: '\/izzy\/quests'/);
});

test('date plans allow one activity and only mark on the day of the date', () => {
  const sql = readFileSync('supabase/migrations/202612080030_date_night_single_activity.sql', 'utf8');
  assert.match(sql, /cardinality\(p_steps\) < 1/);
  const plans = readFileSync('components/couple/DatePlans.tsx', 'utf8');
  assert.match(plans, /markOpen/);
  assert.match(plans, /date-plans-changed/);
});

test('unearned event cosmetics without art stay off the wardrobe grid', () => {
  const wardrobe = readFileSync('components/companion/CompanionWardrobe.tsx', 'utf8');
  assert.match(wardrobe, /item\.owned \|\| !item\.id\.startsWith\('evt-'\)/);
});
