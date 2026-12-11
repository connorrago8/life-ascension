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

test('partner daily assignments never become phantom daily occurrences after completion or date rollover', () => {
  const assignment = { ...daily, domain: 'relationships', companion_one_shot: true, scheduled_for: '2026-12-04' };
  const original = { id: 'assigned-original', quest_id: assignment.id, due_date: assignment.scheduled_for, status: 'available' };
  const build = (instances, day = today) => buildCategoryRows({ quests: [assignment], instances, today: day });
  assert.equal(build([original])[0].instanceId, original.id);
  assert.equal(build([original])[0].due, assignment.scheduled_for);
  assert.deepEqual(build([{ ...original, status: 'completed' }]), []);
  // Completed older instances are normally absent from the board query.
  assert.deepEqual(build([]), []);
  assert.equal(build([original], '2026-12-11')[0].graceUntil, '2026-12-11');
  assert.deepEqual(build([original], '2026-12-12'), []);
});

test('partner weekly assignments do not reopen in a new week, real repeating quests do', () => {
  const assignment = { ...weekly, domain: 'relationships', companion_one_shot: true, scheduled_for: today };
  const original = { id: 'assigned-week', quest_id: assignment.id, due_date: weekStart(today), status: 'available' };
  const build = (quest, instances, day) => buildCategoryRows({ quests: [quest], instances, today: day });
  assert.equal(build(assignment, [original], today)[0].instanceId, original.id);
  assert.deepEqual(build(assignment, [{ ...original, status: 'completed' }], today), []);
  assert.deepEqual(build(assignment, [], '2026-12-08'), []);
  assert.equal(build(assignment, [original], '2026-12-12')[0].instanceId, original.id);
  assert.deepEqual(build(assignment, [original], '2026-12-13'), []);
  assert.equal(build(weekly, [], '2026-12-08')[0].status, 'available');
});

test('partner grace is inclusive and undated shared ideas have no false deadline', async () => {
  const { partnerQuestWindow, partnerWindowLabel } = await import('../lib/ascension/partnerWindow.ts');
  const { coupleAvailabilityLabel } = await import('../lib/coupleQuestView.ts');
  assert.equal(partnerQuestWindow('2026-12-01', 'daily', '2026-12-08').state, 'current');
  assert.equal(partnerQuestWindow('2026-12-01', 'daily', '2026-12-09').state, 'expired');
  assert.equal(partnerQuestWindow('2026-12-01', 'daily', '2026-11-30').state, 'upcoming');
  assert.equal(partnerQuestWindow(null, 'daily', today).state, 'unknown');
  assert.equal(partnerWindowLabel(partnerQuestWindow('2026-12-01', 'daily', '2026-12-08')), 'Available through 2026-12-08');
  assert.equal(coupleAvailabilityLabel('weekly'), 'Available this week');
  assert.equal(coupleAvailabilityLabel('monthly'), 'Available this month');
  assert.equal(coupleAvailabilityLabel('once'), 'Anytime');
});
