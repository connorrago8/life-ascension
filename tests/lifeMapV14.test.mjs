import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { daysUntil, dueQuestState, nextDueDate, visibleDueQuests } from '../lib/financeDue.ts';
import { cleanStreak, milestoneProgress } from '../lib/lifeLevers.ts';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');

test('due dates lock at seven days, alert at three, and miss after grace', () => {
  assert.equal(nextDueDate('2026-12-01', 3), '2026-12-03');
  assert.equal(dueQuestState('2026-12-01', 3, false), 'visible');
  assert.equal(dueQuestState('2026-11-26', 3, false), 'locked');
  assert.equal(dueQuestState('2026-12-01', 20, false), 'hidden');
  assert.equal(dueQuestState('2026-11-25', 3, false), 'missing');
  assert.equal(daysUntil('2026-12-04', '2026-12-03'), -1);
  assert.equal(dueQuestState('2026-12-04', 3, false), 'grace');
  assert.equal(dueQuestState('2026-12-07', 3, false), 'missing');
  assert.equal(dueQuestState('2026-12-01', 3, true), 'completed');
  const rows = [
    { state: 'visible' }, { state: 'grace' }, { state: 'missing' }, { state: 'completed' }, { state: 'locked' },
  ];
  assert.equal(visibleDueQuests(rows).length, 3);
  assert.equal(milestoneProgress([]), null);
  assert.equal(milestoneProgress([{ weight: 1, done: true }, { weight: 1, done: false }])?.label, '1 of 2 milestones');
  assert.equal(cleanStreak([{ day: '2026-12-06', kind: 'urge' }, { day: '2026-12-07', kind: 'done' }], '2026-12-07'), 2);
  assert.equal(cleanStreak([{ day: '2026-12-07', kind: 'slip' }], '2026-12-07'), 0);
});

test('the map, due list, and recap labels stay owner-scoped', () => {
  const page = read('app/(app)/life-map/page.tsx');
  const due = read('components/ascension/FinanceDueList.tsx');
  const recap = read('components/couple/SundayRecapCard.tsx');
  assert.match(page, /Daily levers/);
  assert.match(page, /What changed\?/);
  assert.match(page, /Only you/);
  assert.match(page, /Your map starts with the direction you choose\./);
  assert.doesNotMatch(due, /\bamount\b|\bbalance\b|\bapr\b|\bminimum\b/);
  assert.match(recap, /My week/);
  assert.match(recap, /Together/);
  assert.doesNotMatch(read('app/(app)/companion/page.tsx'), /FinanceDueList/);
});
