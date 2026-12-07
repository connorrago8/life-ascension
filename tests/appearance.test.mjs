import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { CREATOR_COPY, HAIR_PALETTE, OPTION_COUNTS, READY_KEYS, SKIN_PALETTE, parseDraft, shouldGate, validateAppearance, LEGACY_APPEARANCE } from '../lib/appearance.ts';
import { CREATOR_GATE_ENABLED } from '../lib/featureFlags.ts';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');

test('appearance options, gate, and palettes stay inside the creator rules', () => {
  assert.deepEqual(OPTION_COUNTS, { body: 7, skin: 9, hair_cut: 9, hair_color: 9, eye_shape: 5, iris: 7, face: 5, brow: 4, nose: 4, mouth: 4, outfit: 5 });
  for (const keys of Object.values(READY_KEYS)) assert.ok(keys.includes('legacy_original'));
  assert.equal(READY_KEYS.skin.length, 9);
  assert.equal(READY_KEYS.hair_color.length, 9);
  assert.equal(READY_KEYS.iris.length, 7);
  assert.equal(READY_KEYS.body.length, 1);
  assert.equal(validateAppearance({ ...LEGACY_APPEARANCE, body: 'slim' }), CREATOR_COPY.asset);
  assert.equal(validateAppearance({ ...LEGACY_APPEARANCE, skin: 'nope' }), CREATOR_COPY.asset);
  assert.equal(validateAppearance(LEGACY_APPEARANCE), null);
  assert.deepEqual(parseDraft(null, 0), null);
  assert.deepEqual(parseDraft(JSON.stringify({ appearance: LEGACY_APPEARANCE, revision: 1 }), 2), { conflict: true });
  assert.equal(shouldGate({ completed: false, path: '/quests', enabled: true }), true);
  assert.equal(shouldGate({ completed: true, path: '/quests', enabled: true }), false);
  assert.equal(shouldGate({ completed: null, path: '/quests', enabled: true }), false);
  assert.equal(shouldGate({ completed: false, path: '/create-hero', enabled: true }), false);
  assert.equal(shouldGate({ completed: false, path: '/api/health/sleep', enabled: true }), false);
  assert.equal(shouldGate({ completed: false, path: '/play/crypt', enabled: true }), false);
  assert.equal(shouldGate({ completed: false, path: '/quests', enabled: false }), false);
  assert.equal(CREATOR_GATE_ENABLED, process.env.NEXT_PUBLIC_CREATOR_GATE !== 'off');
  const hex = /^#[0-9a-f]{6}$/;
  const skins = Object.values(SKIN_PALETTE);
  assert.equal(new Set(skins.map((row) => row.join(','))).size, 8);
  for (const [light, base, shadow] of skins) {
    assert.match(light, hex); assert.match(base, hex); assert.match(shadow, hex);
    assert.notEqual(light.toLowerCase(), '#ff2bd6');
    assert.notEqual(light.toLowerCase(), '#00f0ff');
  }
  const copySource = read('app/(app)/create-hero/page.tsx') + read('lib/appearance.ts');
  for (const phrase of Object.values(CREATOR_COPY)) assert.ok(copySource.includes(phrase), phrase);
  const palette = JSON.parse(read('art/izzy-v1/qa/appearance-palette.json'));
  assert.deepEqual(palette.base_body.recolor.includes('#101218'), false);
  assert.deepEqual(palette.base_body.recolor.includes('#2e3446'), false);
  const source = read('lib/appearance.ts') + read('lib/spriteRecolor.ts');
  assert.doesNotMatch(source, /lib\/finance|lib\/nutrition|appleHealth/);
});
