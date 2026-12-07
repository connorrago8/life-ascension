import assert from 'node:assert/strict';
import test from 'node:test';
import { WARDROBE_COPY, filterItems, itemState, stateCopy, stateCounts } from '../lib/wardrobeView.ts';

const items = [
  { id: 'a', label: 'Aura', unlockLevel: 48, wearSlot: 'aura', owned: true, worn: true, fresh: false },
  { id: 'b', label: 'Gloves', unlockLevel: 2, wearSlot: 'hands', owned: true, worn: false, fresh: true },
  { id: 'c', label: 'Pants', unlockLevel: 6, wearSlot: 'legs', owned: true, worn: false, fresh: false },
  { id: 'd', label: 'Gown', unlockLevel: 50, wearSlot: 'torso', owned: false, worn: false, fresh: false },
];

test('wardrobe state, order, and filters stay exact', () => {
  assert.equal(itemState(items[0]), 'worn');
  assert.equal(itemState(items[1]), 'new');
  assert.equal(itemState(items[2]), 'unlocked');
  assert.equal(itemState(items[3]), 'locked');
  assert.equal(stateCopy('worn'), 'Equipped');
  assert.equal(stateCopy('new'), 'New gear');
  assert.equal(stateCopy('unlocked'), 'Ready to wear');
  assert.equal(stateCopy('locked', 50), 'Unlocks at Level 50');
  assert.equal(WARDROBE_COPY.loading, 'Checking wardrobe…');
  assert.equal(WARDROBE_COPY.saved('Nightgrip Gloves'), 'Nightgrip Gloves equipped');
  assert.equal(WARDROBE_COPY.failed, "Outfit didn't save. Your previous gear is still on.");
  assert.deepEqual(filterItems(items).map((item) => item.id), ['a', 'b', 'c', 'd']);
  assert.deepEqual(filterItems(items, { state: 'new', wearSlot: 'hands', query: 'glo' }).map((item) => item.id), ['b']);
  assert.deepEqual(filterItems(items, { query: 'missing' }), []);
  assert.equal(stateCounts(items).locked, 1);
  assert.equal(stateCounts(items).all, 4);
});
