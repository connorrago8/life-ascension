import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import {
  connorRevealQueue,
  izzyRevealQueue,
  levelUpKind,
  markSeenAfter,
  readConnorLevel,
} from '../lib/levelUpReveal.ts';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');

test('Connor from 1 to 5 queues level 2 and 4, and an empty store seeds nothing', () => {
  assert.deepEqual(connorRevealQueue(2, 5).map((item) => item.unlockLevel), [4]);
  assert.deepEqual(connorRevealQueue(1, 5).map((item) => item.unlockLevel), [2, 4]);
  assert.deepEqual(connorRevealQueue(null, 5), []);
});

test('stored Connor level accepts a legacy number and re-seeds another user', () => {
  assert.deepEqual(readConnorLevel('4', 'connor'), { seed: false, previous: 4 });
  assert.deepEqual(readConnorLevel('connor:6', 'connor'), { seed: false, previous: 6 });
  assert.deepEqual(readConnorLevel('izzy:6', 'connor'), { seed: true, previous: null });
});

test('Izzy queue is fresh pieces in unlock order and milestones stay quiet otherwise', () => {
  assert.deepEqual(izzyRevealQueue([
    { id: 'b', unlockLevel: 4, fresh: true },
    { id: 'a', unlockLevel: 2, fresh: true },
    { id: 'c', unlockLevel: 6, fresh: false },
  ]), ['a', 'b']);
  assert.equal(levelUpKind(5, false), 'sheet');
  assert.equal(levelUpKind(7, false), 'quiet');
  assert.equal(levelUpKind(52, false), 'quiet');
  assert.equal(levelUpKind(50, false), 'sheet');
  assert.equal(markSeenAfter(0, 2), false);
  assert.equal(markSeenAfter(1, 2), true);
});

test('the reveal sheet is mounted once and Not now does not wear gear', () => {
  const shell = read('app/components/AppShell.tsx');
  const sheet = read('components/CosmeticLevelUp.tsx');
  assert.match(shell, /<LevelUpReveal \/>/);
  assert.match(sheet, /Nothing equips itself/);
  assert.match(sheet, /Not now/);
  assert.match(sheet, /prefers-reduced-motion/);
  assert.doesNotMatch(read('components/LevelUpReveal.tsx'), /companion_wear_cosmetic|adventurer_set_worn/);
  assert.match(read('components/LevelUpReveal.tsx'), /companion_wardrobe/);
  assert.match(read('components/LevelUpReveal.tsx'), /markSeenAfter/);
  assert.match(read('components/LevelUpReveal.tsx'), /companion_mark_cosmetics_seen/);
  assert.doesNotMatch(read('components/companion/CompanionWardrobe.tsx').split('async function markSeen')[0], /companion_mark_cosmetics_seen/);
});
