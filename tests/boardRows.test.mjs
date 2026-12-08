import assert from 'node:assert/strict';
import test from 'node:test';
import { prioritizeQuests } from '../lib/ascension/board.ts';
import { buildCategoryRows, dropConfirmedRows, dueDayKey } from '../lib/ascension/boardRows.ts';
import { weekStart } from '../lib/questStreak.ts';

const today = '2026-12-05';
const daily = { id: 'walk', title: 'Walk', domain: 'personal', cadence: 'daily' };
const weekly = { id: 'review', title: 'Review', domain: 'personal', cadence: 'weekly' };
const once = { id: 'call', title: 'Call', domain: 'personal', cadence: 'once' };

function rows(instances, extra = {}) {
  return buildCategoryRows({ quests: [daily, weekly, once], instances, today, ...extra });
}

test('a completed daily stays hidden for a plain date, an ISO due date, and a truncated page', () => {
  assert.equal(dueDayKey('2026-12-05T00:00:00.000Z'), '2026-12-05');
  const plain = rows([{ id: 'd1', quest_id: 'walk', due_date: today, status: 'completed' }]);
  assert.equal(plain.some((row) => row.questId === 'walk'), false);
  const iso = rows([{ id: 'd2', quest_id: 'walk', due_date: '2026-12-05T00:00:00.000Z', status: 'completed' }]);
  assert.equal(iso.some((row) => row.questId === 'walk'), false);
  const truncated = buildCategoryRows({
    quests: [daily],
    instances: [],
    today,
    periodComplete: false,
  });
  assert.equal(truncated.some((row) => row.questId === 'walk'), false);
});

test('a completed weekly for this week is hidden and a completed one-off is hidden', () => {
  const week = weekStart(today);
  const built = rows([
    { id: 'w1', quest_id: 'review', due_date: `${week}T00:00:00.000Z`, status: 'completed' },
    { id: 'o1', quest_id: 'call', due_date: '2026-12-01', status: 'completed' },
  ]);
  assert.equal(built.some((row) => row.questId === 'review'), false);
  assert.equal(built.some((row) => row.questId === 'call'), false);
});

test('a daily with no instance still shows as available', () => {
  const built = rows([]);
  const walk = built.find((row) => row.questId === 'walk');
  assert.equal(walk?.status, 'available');
  assert.equal(walk?.due, today);
  assert.equal(walk?.place, 'current');
});

test('prioritizeQuests excludes completed rows', () => {
  const ranked = prioritizeQuests([
    { title: 'Done', due: today, status: 'completed' },
    { title: 'Open', due: today, status: 'available' },
  ], today, null);
  assert.deepEqual(ranked.map((row) => row.title), ['Open']);
});

test('a confirmed completion stays gone when a later load is aborted', () => {
  const visible = rows([]);
  const walk = visible.find((row) => row.questId === 'walk');
  const confirmed = new Set([`${walk.key}|${walk.due}`]);
  assert.equal(dropConfirmedRows(visible, confirmed).some((row) => row.questId === 'walk'), false);
  const stale = rows([{ id: 'd1', quest_id: 'walk', due_date: today, status: 'available' }]);
  assert.equal(dropConfirmedRows(stale, confirmed).some((row) => row.questId === 'walk'), false);
});

test('parallel reads cannot turn a confirmed completion back into an available row', async () => {
  const { mergeCategoryInstances } = await import('../lib/ascension/boardRows.ts');
  const stale = { id: 'w1', quest_id: 'review', due_date: weekStart(today), status: 'available' };
  const done = { ...stale, status: 'completed' };
  for (const reads of [[[done], [stale]], [[stale], [done]]]) {
    assert.deepEqual(mergeCategoryInstances(reads), [done]);
    assert.equal(rows(mergeCategoryInstances(reads)).some((row) => row.questId === 'review'), false);
  }
});

test('shared completion confirmations only suppress the completed period, not next week', async () => {
  const { couplePeriodKey } = await import('../lib/coupleQuestView.ts');
  const current = { key: 'couple:shared', due: null, completionPeriod: couplePeriodKey('weekly', today) };
  const next = { ...current, completionPeriod: couplePeriodKey('weekly', '2026-12-08') };
  const confirmed = new Set([current.key + '|' + current.completionPeriod]);
  assert.deepEqual(dropConfirmedRows([current, next], confirmed), [next]);
  assert.equal(couplePeriodKey('monthly', today), '2026-12-01');
  assert.equal(couplePeriodKey('once', today), '0001-01-01');
});
