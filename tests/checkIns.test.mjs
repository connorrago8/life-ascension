import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { checkInProblem, FEELING_PROMPT, HELP_PROMPT, shareLabel } from '../lib/checkIns.ts';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');

test('check-ins stay private, optional, and free of scores', () => {
  assert.equal(FEELING_PROMPT, 'How are you feeling today?');
  assert.equal(HELP_PROMPT, 'What would help this week?');
  assert.equal(shareLabel('Izzy', false), 'Share with Izzy');
  assert.equal(shareLabel('Izzy', true), 'Stop sharing');
  assert.equal(checkInProblem('  ', ''), 'Write at least one note.');
  assert.equal(checkInProblem('a'.repeat(501), ''), 'Keep it under 500 characters.');
  assert.equal(checkInProblem('<b>hi</b>', ''), 'Plain text only.');
  assert.equal(checkInProblem('Tired', ''), null);
  const card = read('components/couple/CheckInCard.tsx');
  const lib = read('lib/checkIns.ts');
  assert.match(card, /Save privately/);
  assert.match(card, /Share with \$\{partnerName\}/);
  assert.match(card, />Skip</);
  assert.match(card, /onClick=\{\(\) => \{ setOpen\(false\); setMessage\(''\); \}\}>Skip/);
  for (const source of [card, lib]) {
    assert.doesNotMatch(source, /\bxp\b|score|streak|rating/i);
    assert.doesNotMatch(source, /localStorage|reminder|notification/i);
    assert.doesNotMatch(source, /lib\/finance|lib\/nutrition|appleHealth|relationshipHearts|levelUp|wardrobe|questStreak/);
  }
  assert.match(read('app/(app)/companion/page.tsx'), /CheckInCard/);
});
