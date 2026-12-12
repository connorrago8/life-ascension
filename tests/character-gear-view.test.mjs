import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import ts from 'typescript';

const require = createRequire(import.meta.url);
function load(source, resolver) {
  const js = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const mod = { exports: {} };
  new Function('require', 'module', 'exports', js)(resolver, mod, mod.exports);
  return mod.exports;
}
async function viewModule() {
  const appearance = load(await readFile(new URL('../lib/preview/appearance.ts', import.meta.url), 'utf8'), require);
  const view = load(await readFile(new URL('../lib/preview/characterGearView.ts', import.meta.url), 'utf8'),
    (name) => name === './appearance' ? appearance : require(name));
  return { appearance, view };
}

test('unverified account hides every sample item and never grants an equip action', async () => {
  const { appearance, view } = await viewModule();
  const demo = appearance.appearanceFromLoadout({
    equipmentIds: ['travelers-hood', 'walking-staff', 'wayfarer-coat'],
    colors: { belt: '#FFFFFF' },
  });
  const result = view.characterGearView('unverified', demo);
  assert.deepEqual(result.appearance.equipment, []);
  assert.equal(result.beltStage, 'starter');
  assert.equal(result.canChange, false);
  assert.notEqual(result.appearance.belt, demo.belt);
});

test('preview retains its session-only cosmetics without promoting them to ownership', async () => {
  const { appearance, view } = await viewModule();
  const demo = appearance.appearanceFromLoadout({ equipmentIds: ['walking-staff'] });
  const result = view.characterGearView('preview', demo);
  assert.equal(result.appearance, demo);
  assert.equal(result.beltStage, undefined);
  assert.equal(result.canChange, true);
});

test('authenticated character route opts out of preview loadout even when preview storage exists', async () => {
  const route = await readFile(new URL('../app/(app)/character/page.tsx', import.meta.url), 'utf8');
  const screen = await readFile(new URL('../components/preview/CharacterScreen.tsx', import.meta.url), 'utf8');
  assert.match(route, /equipmentMode=\{state\.preview \? 'preview' : state\.gear \? 'verified' : 'unverified'\}/);
  // Compact header: five stats and a slim level bar from verified XP; no big Lifetime XP card.
  assert.doesNotMatch(route, /Lifetime XP: \{state\.xp\}/);
  assert.match(route, /const progress = levelFor\(state\.xp\)/);
  // The hero shows the level in a labeled progress ring fed by the same verified progress.
  assert.match(route, /level=\{progress\.level\}/);
  assert.match(route, /xpIntoLevel=\{progress\.xpIntoLevel\} xpForNext=\{progress\.xpForNext\}/);
  assert.match(await readFile(new URL('../components/character/LevelRing.tsx', import.meta.url), 'utf8'), /role="progressbar"/);
  assert.match(screen, /characterGearView\(equipmentMode, appearance, verifiedGear\)/);
  assert.match(screen, /visibleAppearance = displayName \? \{ \.\.\.gearView\.appearance, name: displayName \}/);
  assert.match(screen, /homeCharacterModel\(visibleAppearance\)/);
  assert.match(screen, /beltPreviewStage=\{gearView\.beltStage\}/);
  assert.match(screen, /if \(gearView\.canChange\) \{\s*return PREVIEW_CATALOG/);
  assert.match(screen, /gearView\.canChange && !hideSampleStats/);
});

test('verified armor needs both server-owned and equipped evidence, not XP or preview storage', async () => {
  const { appearance, view } = await viewModule();
  const demo = appearance.appearanceFromLoadout({
    equipmentIds: ['ashen-hood', 'walking-staff', 'ember-coat'],
  });
  const ownedOnly = view.characterGearView('verified', demo, {
    ownedItemIds: ['ashen-hood'], equippedItemIds: [],
  });
  assert.deepEqual(ownedOnly.appearance.equipment, []);
  assert.equal(ownedOnly.source, 'verified');
  assert.equal(ownedOnly.canChange, false);
  assert.equal(ownedOnly.beltStage, 'starter');

  const forgedEquip = view.characterGearView('verified', demo, {
    ownedItemIds: [], equippedItemIds: ['ashen-hood'],
  });
  assert.deepEqual(forgedEquip.appearance.equipment, []);
  assert.equal(forgedEquip.canChange, false);

  const earned = { ownedItemIds: ['ashen-hood'], equippedItemIds: ['ashen-hood'] };
  const firstLoad = view.characterGearView('verified', demo, earned);
  const refreshLoad = view.characterGearView('verified', appearance.appearanceFromLoadout({
    equipmentIds: ['walking-staff'],
  }), earned);
  assert.deepEqual(firstLoad.appearance.equipment.map((item) => item.id), ['ashen-hood']);
  assert.deepEqual(refreshLoad.appearance.equipment.map((item) => item.id), ['ashen-hood']);
  assert.equal(firstLoad.canChange, false);
  assert.equal(firstLoad.beltStage, 'starter');
  assert.equal(firstLoad.source, 'verified');
});

test('verified gear fails closed on absent, malformed or unsupported ownership data', async () => {
  const { appearance, view } = await viewModule();
  const demo = appearance.appearanceFromLoadout({ equipmentIds: ['ashen-hood'] });
  for (const invalid of [undefined, null, {}, { ownedItemIds: 'ashen-hood', equippedItemIds: ['ashen-hood'] },
    { ownedItemIds: ['ashen-hood'], equippedItemIds: null }]) {
    const result = view.characterGearView('verified', demo, invalid);
    assert.deepEqual(result.appearance.equipment, []);
    assert.equal(result.source, 'unverified');
    assert.equal(result.canChange, false);
  }
  const unsupported = view.characterGearView('verified', demo, {
    ownedItemIds: ['ember-coat', 'walking-staff'],
    equippedItemIds: ['ember-coat', 'walking-staff'],
  });
  assert.deepEqual(unsupported.appearance.equipment, []);
  assert.equal(unsupported.source, 'verified');
});

test('verified armor is server-only; authenticated route cannot fabricate the snapshot', async () => {
  const route = await readFile(new URL('../app/(app)/character/page.tsx', import.meta.url), 'utf8');
  const screen = await readFile(new URL('../components/preview/CharacterScreen.tsx', import.meta.url), 'utf8');
  assert.match(route, /equipmentMode=\{state\.preview \? 'preview' : state\.gear \? 'verified' : 'unverified'\}/);
  assert.match(screen, /gearView\.source === 'verified'/);
  assert.match(screen, /verifiedGear\?: AuthenticatedGearSnapshot/);
  assert.match(screen, /if \(gearView\.canChange\) \{\s*return PREVIEW_CATALOG/);
  assert.doesNotMatch(route, /equipmentMode=\{'verified'\}/);
});

test('server snapshot parser rejects malformed, preview and unsupported data', async () => {
  const { view } = await viewModule();
  for (const invalid of [null, [], {}, { ownedItemIds: ['ashen-hood'] },
    { ownedItemIds: 'ashen-hood', equippedItemIds: [] },
    { ownedItemIds: ['walking-staff'], equippedItemIds: [] },
    { ownedItemIds: ['ashen-hood'], equippedItemIds: [42] }]) {
    assert.equal(view.parseAuthenticatedGearSnapshot(invalid), null);
  }
  assert.deepEqual(view.parseAuthenticatedGearSnapshot({
    ownedItemIds: ['ashen-hood'], equippedItemIds: ['ashen-hood'],
  }), { ownedItemIds: ['ashen-hood'], equippedItemIds: ['ashen-hood'] });
});

test('authenticated armor controls call only owner-checked RPC and refresh after success', async () => {
  const route = await readFile(new URL('../app/(app)/character/page.tsx', import.meta.url), 'utf8');
  const screen = await readFile(new URL('../components/preview/CharacterScreen.tsx', import.meta.url), 'utf8');
  assert.match(route, /client\.rpc\('get_earned_gear'\)/);
  assert.match(route, /parseAuthenticatedGearSnapshot\(gearResult\.data\)/);
  assert.match(route, /rpc\('equip_earned_armor'/);
  assert.match(route, /await load\(\)/);
  assert.match(screen, /serverEquip = gearView\.source === 'verified' && Boolean\(verifiedGear\) && Boolean\(onEquipItem\)/);
  assert.match(screen, /busy=\{armorBusy\}/);
  assert.match(await readFile(new URL('../components/character/GearRow.tsx', import.meta.url), 'utf8'), /disabled=\{busy\}/);
  assert.match(route, /canRequestEquip\(verifiedLevel, state\.gear\.ownedItemIds, slot, itemId\)/);
  assert.doesNotMatch(route, /sessionStorage\\.setItem/);
});

test('authenticated gear parser rejects equipped-but-unowned and duplicate items', async () => {
  const { view } = await viewModule();
  const invalid = [
    { ownedItemIds: [], equippedItemIds: ['ashen-hood'] },
    { ownedItemIds: ['ashen-hood', 'ashen-hood'], equippedItemIds: [] },
    { ownedItemIds: ['ashen-hood'], equippedItemIds: ['ashen-hood', 'ashen-hood'] },
  ];
  for (const snapshot of invalid) {
    assert.equal(view.parseAuthenticatedGearSnapshot(snapshot), null);
  }
  assert.deepEqual(view.parseAuthenticatedGearSnapshot({
    ownedItemIds: ['ashen-hood'], equippedItemIds: ['ashen-hood'],
  }), { ownedItemIds: ['ashen-hood'], equippedItemIds: ['ashen-hood'] });
});

test('Ashen Hood milestone never promotes XP or unavailable gear into ownership', async () => {
  const { view } = await viewModule();
  const empty = { ownedItemIds: [], equippedItemIds: [] };
  const owned = { ownedItemIds: ['ashen-hood'], equippedItemIds: [] };
  assert.equal(view.ASHEN_HOOD_XP_MILESTONE, 10);
  assert.deepEqual(view.earnedArmorMilestone(9, empty),
    { status: 'earning', remainingXp: 1 });
  assert.deepEqual(view.earnedArmorMilestone(10, empty),
    { status: 'eligible-unconfirmed', remainingXp: 0 });
  assert.deepEqual(view.earnedArmorMilestone(100, null),
    { status: 'unverified', remainingXp: 0 });
  assert.deepEqual(view.earnedArmorMilestone(10, owned),
    { status: 'owned', remainingXp: 0 });
});

test('authenticated Character offers truthful one-line milestone guidance without the adventure card', async () => {
  const route = await readFile(new URL('../app/(app)/character/page.tsx', import.meta.url), 'utf8');
  assert.match(route, /state\.preview \? null : earnedArmorMilestone\(state\.xp, state\.gear\)/);
  assert.match(route, /armorMilestone\.status === 'eligible-unconfirmed'/);
  assert.match(route, /armorMilestone\.status === 'unverified'/);
  // An owned (earned, unequipped) hood is a glowing NEW badge on its slot, not a sentence.
  assert.match(route, /armorMilestone\.status !== 'owned'/);
  assert.match(await readFile(new URL('../lib/character/gearRow.ts', import.meta.url), 'utf8'), /isNew: waiting/);
  assert.match(route, /armorMilestone\.status === 'earning'/);
  assert.doesNotMatch(route, /Continue your adventure|Go to Quest Board|Enter Forgotten Crypt/);
  assert.doesNotMatch(route, /Armor ownership and equipped state are read from your account|Ownership is granted by your account/);
  assert.doesNotMatch(route, /<a className="btn" href="\/play\/crypt">/);
});
