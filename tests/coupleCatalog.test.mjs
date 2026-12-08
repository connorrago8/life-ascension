import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { catalogBoardLabel, COUPLE_QUEST_CATALOG } from '../lib/coupleQuestCatalog.ts';
import { COUPLE_QUEST_PACK, coupleTitleKey } from '../lib/coupleQuestPack.ts';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');

const RENAMES = [
  ['kitchen-co-op', 'Cook a New Recipe Together', 'Evening wind-down', 'new recipe, not the routine wind-down'],
  ['ten-minute-reset', 'Ten-Minute Shared Tidy', 'Sunday reset', 'short tidy, not the full Sunday reset'],
  ['neighborhood-detour', 'Explore a New Walking Route', 'A walk without phones', 'new route, not the phone-free walk'],
  ['choose-the-soundtrack', 'Three Songs Each', 'Make a shared playlist', 'three songs each, not the full shared playlist'],
  ['museum-of-us', 'Five Objects, Five Stories', 'Memory lane', 'objects, not the broader Memory lane'],
  ['dream-map', 'Sketch a Future Trip', 'Our next chapter', 'a trip sketch, not choosing a general shared goal'],
  ['gratitude-exchange', 'Exchange One Specific Thank-You', 'A real check-in', 'one specific thank-you, not a full check-in'],
  ['local-explorer', 'Visit an Unfamiliar Local Spot', 'Try something new', 'unfamiliar spot, not trying anything new'],
  ['winter-nest', 'Create a Cozy Indoor Evening', 'At-home movie night', 'a cozy evening, not a movie night'],
];

const UNCHANGED_V4 = [
  'Two-Song Dance', 'No-Screen Breakfast', 'Sunset Watch', 'Mystery Ingredient', 'Photo Re-creation',
  'Skill Swap', 'Letter for Later', 'First Warm Walk', 'Summer Picnic', 'Autumn Recipe', 'Season in Pictures',
];

test('the couple catalog keeps the pack and renames nine overlaps', () => {
  assert.equal(COUPLE_QUEST_CATALOG.length, 35);
  assert.equal(new Set(COUPLE_QUEST_CATALOG.map((entry) => entry.key)).size, 35);
  assert.equal(new Set(COUPLE_QUEST_CATALOG.map((entry) => coupleTitleKey(entry.title))).size, 35);
  assert.deepEqual(
    COUPLE_QUEST_CATALOG.filter((entry) => entry.series === 'v2').map((entry) => entry.title),
    COUPLE_QUEST_PACK.map((entry) => entry.title),
  );
  assert.equal(COUPLE_QUEST_CATALOG.filter((entry) => entry.distinctFrom).length, 9);
  for (const [key, title, from, action] of RENAMES) {
    const entry = COUPLE_QUEST_CATALOG.find((item) => item.key === key);
    assert.equal(entry?.title, title);
    assert.equal(entry?.distinctFrom, from);
    assert.equal(entry?.distinctAction, action);
  }
  for (const title of UNCHANGED_V4) {
    assert.equal(COUPLE_QUEST_CATALOG.some((entry) => entry.series === 'v4' && entry.title === title && !entry.distinctFrom), true);
  }
  for (const entry of COUPLE_QUEST_CATALOG) {
    assert.ok(entry.title.length <= 120);
    assert.ok(entry.description.length <= 500);
  }
  assert.equal(catalogBoardLabel(COUPLE_QUEST_CATALOG[0], [COUPLE_QUEST_CATALOG[0].title]), 'On our board');
  const renamed = COUPLE_QUEST_CATALOG.find((entry) => entry.key === 'kitchen-co-op');
  assert.equal(catalogBoardLabel(renamed, ['Evening wind-down']), 'Different from Evening wind-down: new recipe, not the routine wind-down');
  const source = read('lib/coupleQuestCatalog.ts') + read('components/couple/CoupleQuestBrowser.tsx');
  assert.doesNotMatch(source, /\bxp\b/i);
  assert.doesNotMatch(read('components/couple/CoupleQuestBrowser.tsx'), /Add all/);
  assert.match(read('components/couple/CoupleQuestBrowser.tsx'), /couple_quest_create/);
  assert.match(read('components/couple/CoupleQuestBrowser.tsx'), /coupleTitleKey|catalogBoardLabel/);
});
