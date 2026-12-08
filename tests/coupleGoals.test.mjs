import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { COUPLE_GOAL_PACK, goalProgress, goalStepState, sanitizeGoal, sealSeenOnce } from '../lib/coupleGoalPack.ts';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');

test('five couple goals keep their steps and pay nothing extra', () => {
  assert.deepEqual(COUPLE_GOAL_PACK.map((goal) => goal.steps.length), [5, 5, 5, 6, 6]);
  assert.equal(new Set(COUPLE_GOAL_PACK.map((goal) => goal.key)).size, 5);
  assert.equal(sanitizeGoal(['a', 'b'], '', null, '2026-12-07'), 'Invalid goal');
  assert.equal(sanitizeGoal(['a', 'b', 'c', 'd', 'e', 'f', 'g'], '', null, '2026-12-07'), 'Invalid goal');
  assert.equal(sanitizeGoal(['a', 'b', 'c'], '<b>', null, '2026-12-07'), 'Invalid goal');
  assert.equal(sanitizeGoal(['a', 'b', 'c'], 'x'.repeat(201), null, '2026-12-07'), 'Invalid goal');
  assert.equal(sanitizeGoal(['a', 'b', 'c'], 'dinner', '2026-12-01', '2026-12-07'), 'Invalid goal');
  assert.equal(goalStepState(1, [], false).state, 'next');
  assert.equal(goalStepState(2, [], false).lockReason, 'Finish the earlier step first');
  assert.equal(goalStepState(2, [1], true).lockReason, 'Next step opens tomorrow at 5 AM');
  assert.equal(goalProgress(1, 5), '1/5');
  assert.equal(sealSeenOnce('g1'), true);
  assert.equal(sealSeenOnce('g1'), false);
  const source = read('lib/coupleGoalPack.ts');
  assert.doesNotMatch(source, /connorXp|izzyXp|\bxp\b/i);
  assert.doesNotMatch(source, /lib\/finance|lib\/nutrition|appleHealth/);
  const view = read('lib/coupleGoalView.ts');
  assert.doesNotMatch(view, /connorXp|izzyXp|\bxp\b/i);
  for (const path of ['components/couple/GoalsPanel.tsx', 'components/couple/GoalSealSheet.tsx', 'lib/coupleGoalView.ts', 'lib/coupleGoalPack.ts']) {
    assert.doesNotMatch(read(path), /lib\/finance|lib\/nutrition|appleHealth/);
  }
  assert.match(read('components/couple/GoalSealSheet.tsx'), /Goal complete: \{title\}\. Goal Seal earned\./);
  assert.match(read('components/couple/GoalsPanel.tsx'), /Big plans begin with one small step\./);
});
