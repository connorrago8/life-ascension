import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { ADVENTURER_COSMETICS } from '../lib/adventurerCosmetics.ts';
import { PASS_TIERS } from '../lib/companionPass.ts';
import { RARITY_LABEL, rarityForLevel } from '../lib/cosmeticRarity.ts';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');

test('rarity bands match for Izzy and Connor and stay text-only', () => {
  const level = PASS_TIERS.filter((item) => item.grantKind === 'level');
  const bands = { common: 0, rare: 0, epic: 0, legendary: 0 };
  for (const item of level) bands[item.rarity] += 1;
  assert.deepEqual(bands, { common: 5, rare: 7, epic: 8, legendary: 5 });
  const connorLevel = ADVENTURER_COSMETICS.filter((item) => item.grantKind !== 'event');
  assert.equal(connorLevel.length, 25);
  for (const item of connorLevel) {
    const izzy = level.find((tier) => tier.unlockLevel === item.unlockLevel);
    assert.equal(item.rarity, izzy.rarity);
    assert.equal(item.rarity, rarityForLevel(item.unlockLevel));
  }
  assert.equal(PASS_TIERS.find((item) => item.id === 'neon-yoga-wrap').rarity, 'rare');
  assert.deepEqual(Object.values(RARITY_LABEL), ['Common', 'Rare', 'Epic', 'Legendary']);
  const badge = read('components/wardrobe/RarityBadge.tsx');
  assert.match(badge, /RARITY_LABEL\[rarity\]/);
  assert.match(badge, /prefers-reduced-motion/);
  assert.doesNotMatch(badge, /\bxp\b|\bstats?\b/i);
  const sql = read('supabase/migrations/202612060050_wardrobe_rarity_profile.sql');
  assert.match(sql, /unlock_level <= 10 then 'common'/);
  assert.match(sql, /Rarity is fixed/);
});
