import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync, readdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');

test('Izzy sprite draws the rim-light cleanup patch above each patched strip', () => {
  const hero = read('components/companion/CompanionHero.tsx');
  assert.match(hero, /rimfix\/manifest\.json/);
  assert.match(hero, /\/sprites\/izzy\/\$\{index === 0 \? 'png' : 'rimfix'\}/);
  const manifest = JSON.parse(read('public/sprites/izzy/rimfix/manifest.json'));
  for (const base of ['base_rear', 'base_body', 'base_front']) assert.ok(manifest.strips.includes(base), base);
  const files = readdirSync(new URL('../public/sprites/izzy/rimfix/', import.meta.url));
  for (const strip of manifest.strips) assert.ok(files.includes(`${strip}.svg`), strip);
  // Neon items keep their colour on purpose.
  for (const neon of ['neon-aura__cos_aura', 'silver-neon-hair__cos_hair', 'neon-hair-streak__cos_hair', 'cyber-visor__cos_face']) {
    assert.ok(!manifest.strips.includes(neon), neon);
  }
});

test('rim patches only use palette colours of the sprite, never the rim colours', () => {
  const dir = new URL('../public/sprites/izzy/rimfix/', import.meta.url);
  for (const file of readdirSync(dir).filter((f) => f.endsWith('.svg'))) {
    const svg = readFileSync(new URL(file, dir), 'utf8');
    assert.doesNotMatch(svg, /fill="#(d01aa6|0a8fa3)"/i, file);
    assert.match(svg, /shape-rendering="crispEdges"/, file);
  }
});

test('Izzy sprite gets an even soft glow instead of coloured rim lines', () => {
  assert.match(read('app/polish.css'), /\.companion-hero[^{]*\{[^}]*drop-shadow\(1px 0 0 rgba\(176, 188, 214/s);
});

test("Izzy's profile card uses the Character page XP wording", () => {
  const card = read('components/companion/IzzyProfileCard.tsx');
  assert.match(card, /\{xp\} XP · \{xpForNext\} to the next level/);
  assert.doesNotMatch(card, /\{xp\}\/\{xpForNext\}/);
  assert.match(read('components/companion/CompanionWardrobe.tsx'), /\{wardrobe\.xp\} XP · \{wardrobe\.xpForNext\} to the next level/);
});

test("Izzy's identity section shows her own sprite, not the chibi avatar", () => {
  const hub = read('app/(app)/companion/page.tsx');
  const start = hub.indexOf('<h2>Your identity</h2>');
  const section = hub.slice(start, start + 300);
  assert.match(section, /<CompanionPortrait \/>/);
  assert.doesNotMatch(section, /PixelAvatar/);
  const portrait = read('components/companion/CompanionPortrait.tsx');
  assert.match(portrait, /<CompanionHero/);
  assert.match(portrait, /companion_wardrobe/);
});
