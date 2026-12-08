import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { heartGainNote, heartProgress } from '../lib/relationshipHearts.ts';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');

test('hearts climb three credits at a time and stop at ten', () => {
  assert.equal(heartProgress(0).rank, 'Cordial');
  assert.equal(heartProgress(0).hearts, 0);
  assert.equal(heartProgress(0).label, '0 of 3 toward the next heart');
  assert.equal(heartProgress(2).hearts, 0);
  assert.equal(heartProgress(2).creditsTowardNext, 2);
  assert.equal(heartProgress(2).label, '2 of 3 toward the next heart');
  assert.equal(heartProgress(3).rank, 'Familiar');
  assert.equal(heartProgress(3).hearts, 1);
  assert.equal(heartProgress(29).hearts, 9);
  assert.equal(heartProgress(29).rank, 'Kindred');
  assert.equal(heartProgress(30).hearts, 10);
  assert.equal(heartProgress(30).rank, 'Hearthbound');
  assert.equal(heartProgress(30).full, true);
  assert.equal(heartProgress(30).label, '10 hearts');
  assert.equal(heartProgress(31).hearts, 10);
  assert.equal(heartProgress(31).rank, 'Hearthbound');
  assert.equal(heartProgress(31).full, true);
  assert.equal(heartGainNote('bond', 0, 'Cordial'), null);
  assert.equal(heartGainNote('bond', 1, 'Familiar'), 'Another heart: Familiar.');
  const source = read('components/couple/HeartsMeter.tsx') + read('lib/relationshipHearts.ts');
  assert.doesNotMatch(source, /\bxp\b|opt-in|opt in|settings|toggle/i);
  assert.doesNotMatch(source, /lib\/finance|lib\/nutrition|appleHealth/);
  assert.match(read('components/couple/HeartsMeter.tsx'), /Shared moments/);
  assert.match(read('components/couple/HeartsMeter.tsx'), /Build hearts by following through on plans you both chose\./);
  assert.match(read('app/(app)/companion/page.tsx'), /HeartsMeter/);
  assert.match(read('app/(app)/companion/home/page.tsx'), /HeartsMeter/);
});
