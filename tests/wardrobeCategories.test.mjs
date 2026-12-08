import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { defaultWardrobeCategory, wardrobeCategoryOf, wardrobeCategoryTabs } from '../lib/wardrobeCategories.ts';

// Mirrors the companion catalog on TEST (level pieces, 2 activity pieces, 12 seasonal pieces).
const izzy = [
  { id: 'fingerless-gloves', wearSlot: 'hands', grantKind: 'level', unlockLevel: 2 },
  { id: 'neon-hair-streak', wearSlot: 'hair', grantKind: 'level', unlockLevel: 18 },
  { id: 'silver-neon-hair', wearSlot: 'hair', grantKind: 'level', unlockLevel: 46 },
  { id: 'silver-circlet', wearSlot: 'headwear', grantKind: 'level', unlockLevel: 16 },
  { id: 'nose-ring', wearSlot: 'face_jewelry', grantKind: 'level', unlockLevel: 4 },
  { id: 'cargo-pants', wearSlot: 'legs', grantKind: 'level', unlockLevel: 6 },
  { id: 'crop-top', wearSlot: 'torso', grantKind: 'level', unlockLevel: 8 },
  { id: 'combat-boots', wearSlot: 'feet', grantKind: 'level', unlockLevel: 14 },
  { id: 'wrist-tattoo', wearSlot: 'body_tattoo', grantKind: 'level', unlockLevel: 12 },
  { id: 'hooded-cloak', wearSlot: 'back', grantKind: 'level', unlockLevel: 38 },
  { id: 'neon-aura', wearSlot: 'aura', grantKind: 'level', unlockLevel: 48 },
  { id: 'neon-yoga-wrap', wearSlot: 'accessory', grantKind: 'activity' },
  { id: 'evt-longnight-aura', wearSlot: 'aura', grantKind: 'event' },
].map((item) => ({ ...item, owned: item.grantKind === 'level' && item.unlockLevel <= 4 }));

test('pieces group by wear slot, with seasonal and activity tabs of their own', () => {
  const of = (id) => wardrobeCategoryOf(izzy.find((item) => item.id === id));
  assert.equal(of('cargo-pants'), 'outfits');
  assert.equal(of('combat-boots'), 'outfits');
  assert.equal(of('neon-hair-streak'), 'hair');
  assert.equal(of('silver-circlet'), 'headwear');
  assert.equal(of('fingerless-gloves'), 'accessories');
  assert.equal(of('nose-ring'), 'accessories');
  assert.equal(of('wrist-tattoo'), 'tattoos');
  assert.equal(of('hooded-cloak'), 'cloaks-auras');
  assert.equal(of('neon-aura'), 'cloaks-auras');
  assert.equal(of('neon-yoga-wrap'), 'days');
  assert.equal(of('evt-longnight-aura'), 'seasonal');
  assert.equal(wardrobeCategoryOf({ id: 'x', slot: 'tattoo' }), 'tattoos');
});

test('tabs only list categories with items and count unlocked/total', () => {
  const tabs = wardrobeCategoryTabs(izzy);
  assert.deepEqual(tabs.map((tab) => `${tab.label} ${tab.unlocked}/${tab.total}`), [
    'Outfits 0/3', 'Hair 0/2', 'Headwear 0/1', 'Accessories 2/2', 'Tattoos 0/1', 'Cloaks & auras 0/2', 'From her days 0/1', 'Seasonal 0/1',
  ]);
  assert.ok(!wardrobeCategoryTabs(izzy.filter((i) => i.grantKind !== 'event')).some((tab) => tab.id === 'seasonal'));
});

test('default tab is the first category with a locked piece', () => {
  const tabs = wardrobeCategoryTabs(izzy);
  assert.equal(defaultWardrobeCategory(tabs), 'outfits');
  const allOwned = wardrobeCategoryTabs(izzy.map((item) => ({ ...item, owned: true })));
  assert.equal(defaultWardrobeCategory(allOwned), 'outfits');
  assert.equal(defaultWardrobeCategory([]), null);
});

test('both wardrobes render the sticky category chips and mark locked pieces', () => {
  for (const file of ['components/companion/CompanionWardrobe.tsx', 'components/AdventurerCosmeticTrack.tsx']) {
    const src = readFileSync(file, 'utf8');
    assert.match(src, /<WardrobeCategoryTabs /);
    assert.match(src, /is-locked/);
    assert.doesNotMatch(src, /From her days<\/h2>/);
  }
  const css = readFileSync('app/polish.css', 'utf8');
  assert.match(css, /\.wardrobe-cats \{[^}]*position: sticky/);
  assert.match(css, /\.cq-tier\.is-locked/);
});
