import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const hero = readFileSync(new URL('../components/companion/CompanionHero.tsx', import.meta.url), 'utf8');

test('Izzy stays on the 64 by 96 canvas', () => {
  assert.match(hero, /const width = 64 \* size;/);
  assert.match(hero, /const height = 96 \* size;/);
  assert.match(hero, /64×96/);
  assert.doesNotMatch(hero, /80 \* size|112 \* size/);
});
