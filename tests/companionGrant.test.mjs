import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { freshQueue, grantUnlockedLevel } from '../lib/companionGrant.ts';

const catalog = [
  { id: 'fingerless-gloves', unlockLevel: 2, grantKind: 'level' },
  { id: 'nose-ring', unlockLevel: 4, grantKind: 'level' },
];

test('L1 to L3 owns the level 2 piece fresh and leaves later pieces and worn state alone', () => {
  const worn = [{ id: 'older', fresh: false, worn: true }];
  const first = grantUnlockedLevel(catalog, 3, worn);
  assert.deepEqual(first.inserted, ['fingerless-gloves']);
  assert.equal(first.owned.find((item) => item.id === 'fingerless-gloves')?.fresh, true);
  assert.equal(first.owned.find((item) => item.id === 'older')?.worn, true);
  assert.equal(first.owned.some((item) => item.id === 'nose-ring'), false);
  const again = grantUnlockedLevel(catalog, 3, first.owned);
  assert.deepEqual(again.inserted, []);
  assert.equal(again.owned.find((item) => item.id === 'fingerless-gloves')?.fresh, true);
  assert.deepEqual(freshQueue([
    { id: 'nose-ring', unlockLevel: 4, fresh: true, worn: false },
    { id: 'fingerless-gloves', unlockLevel: 2, fresh: true, worn: false },
  ]), ['fingerless-gloves', 'nose-ring']);
  const sql = readFileSync(new URL('../supabase/migrations/202611110002_companion_pass.sql', import.meta.url), 'utf8');
  const grant = sql.slice(sql.indexOf('function public._companion_grant_unlocked'), sql.indexOf('function public._companion_wardrobe_payload'));
  assert.match(grant, /on conflict do nothing/);
  assert.doesNotMatch(grant, /companion_wear_cosmetic|adventurer_set_worn/);
});
