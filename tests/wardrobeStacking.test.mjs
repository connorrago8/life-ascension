import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { ADVENTURER_COSMETICS } from '../lib/adventurerCosmetics.ts';
import { PASS_TIERS } from '../lib/companionPass.ts';
import { STACK_CONFLICTS, WEAR_SLOT_BY_ID, WEAR_SLOTS } from '../lib/cosmeticLayers.ts';
import { visibleCosmeticIds } from '../lib/adventurerCosmetics.ts';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');

test('wear slots cover Izzy and Connor without changing legacy slots', () => {
  const izzyLevel = PASS_TIERS.filter((tier) => tier.grantKind !== 'event');
  const connorLevel = ADVENTURER_COSMETICS.filter((tier) => tier.grantKind !== 'event');
  assert.equal(izzyLevel.length, 27);
  assert.equal(connorLevel.length, 25);
  assert.equal(PASS_TIERS.length, 39);
  assert.equal(ADVENTURER_COSMETICS.length, 37);
  const migration = read('supabase/migrations/202612060040_wardrobe_stacking.sql');
  for (const slot of WEAR_SLOTS) assert.match(migration, new RegExp(`'${slot.wearSlot}'`));
  for (const tier of izzyLevel) {
    const meta = WEAR_SLOT_BY_ID.companion[tier.id];
    assert.equal(meta.legacySlot, tier.slot);
    assert.equal(meta.unlockLevel, tier.unlockLevel);
    assert.ok(WEAR_SLOTS.some((slot) => slot.wearSlot === meta.wearSlot));
  }
  for (const tier of connorLevel) {
    const meta = WEAR_SLOT_BY_ID.adventurer[tier.id];
    assert.equal(meta.legacySlot, tier.slot);
    assert.equal(meta.unlockLevel, tier.unlockLevel);
  }
  assert.equal(WEAR_SLOT_BY_ID.companion['hand-tattoos'].wearSlot, 'body_tattoo');
  assert.equal(WEAR_SLOT_BY_ID.adventurer.longcoat.wearSlot, 'body_tattoo');
  assert.equal(WEAR_SLOT_BY_ID.companion['obsidian-gown'].layerRole, 'full_outfit');
  assert.equal(WEAR_SLOT_BY_ID.adventurer['legendary-coat'].layerRole, 'full_outfit');
  assert.equal(WEAR_SLOT_BY_ID.companion['neon-yoga-wrap'].wearSlot, 'accessory');
  const sheet = JSON.parse(read('public/sprites/izzy/izzy-sprite.json'));
  assert.ok(sheet.z_order.includes('cos_neck'));
  assert.ok(sheet.z_order.includes('cos_held'));
  assert.equal(sheet.z_order.indexOf('cos_neck'), sheet.z_order.indexOf('cos_jacket') + 1);
  assert.equal(sheet.z_order.indexOf('cos_held'), sheet.z_order.indexOf('cos_gloves') + 1);
  for (const tier of izzyLevel) {
    const entry = sheet.cosmetics[tier.id];
    assert.equal(entry.wear_slot, WEAR_SLOT_BY_ID.companion[tier.id].wearSlot);
    assert.equal(entry.layer_role, WEAR_SLOT_BY_ID.companion[tier.id].layerRole);
    assert.ok(Array.isArray(entry.layers) && entry.layers.length > 0);
  }
  const conflicts = JSON.parse(read('art/izzy-v1/qa/stack-conflicts.json'));
  for (const pair of conflicts.pairs) {
    assert.ok(STACK_CONFLICTS.some((row) => row.ownerKind === 'companion' && row.a === pair.a && row.b === pair.b));
    assert.match(migration, new RegExp(`'companion', '${pair.a}', '${pair.b}'`));
  }
  const hero = read('components/companion/CompanionHero.tsx');
  assert.match(hero, /sharing a layer does not drop an id/);
  assert.match(hero, /onLayer\.sort/);
  assert.deepEqual(visibleCosmeticIds(['rune-belt', 'ember-circlet']), ['rune-belt', 'ember-circlet']);
  assert.doesNotMatch(read('lib/cosmeticLayers.ts'), /finance|nutrition|appleHealth/);
});
