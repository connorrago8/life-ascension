import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync, readdirSync } from 'node:fs';
import { filterItems, sortItems } from '../lib/wardrobeView.ts';
import { ADVENTURER_COSMETICS } from '../lib/adventurerCosmetics.ts';
import { wardrobeCategoryTabs } from '../lib/wardrobeCategories.ts';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');

test('finance page is gated by the account_setup flag', () => {
  const page = read('app/(app)/finance/page.tsx');
  assert.match(page, /usePersonalSetup\(\)/);
  assert.match(page, /personal === false/);
  assert.match(page, /finance-not-set-up/);
  assert.match(page, /personal === null/);
  assert.ok(page.indexOf('personal === false') < page.indexOf('<FinancePanel'));
});

test('quest board waits for the flag before loading and shows a skeleton', () => {
  const board = read('components/ascension/CategoryBoard.tsx');
  assert.match(board, /const flagReady = role\.status === 'ready' && \(personal !== null/);
  assert.match(board, /if \(!flagReady\) return;/);
  assert.match(board, /\{!loaded && \(/);
  assert.match(board, /ascension-skeleton/);
  assert.match(read('components/usePersonalSetup.ts'), /localStorage\.getItem/);
});

test('/settings redirects to the settings home and no link is dead', () => {
  assert.match(read('next.config.ts'), /source: '\/settings', destination: '\/more'/);
  assert.match(read('app/(app)/more/page.tsx'), /Sign out/);
});

test('companion_state migration is idempotent on notices, serialised on spawns, and reversible', () => {
  const up = read('supabase/migrations/202612080075_companion_state_race.sql');
  const down = read('supabase/rollbacks/202612080075_companion_state_race_down.sql');
  assert.match(up, /on conflict \(quest_id, kind\) do nothing/);
  assert.match(up, /pg_advisory_xact_lock/);
  assert.doesNotMatch(down, /on conflict \(quest_id, kind\)/);
  assert.doesNotMatch(down, /pg_advisory_xact_lock/);
  assert.match(down, /companion_state\(\)/);
  assert.doesNotMatch(up, /drop table|delete from|truncate/i);
});

test('Revoke is out of the hearts area, behind a confirm', () => {
  const hub = read('app/(app)/companion/page.tsx');
  assert.doesNotMatch(hub, />Revoke<\/button>/);
  assert.match(hub, /data-testid="disconnect-section"/);
  assert.match(hub, /window\.confirm\(message\)/);
  assert.ok(hub.indexOf('<HeartsMeter />') < hub.indexOf('disconnect-section'));
  const heartsSection = hub.slice(hub.indexOf('<HeartsMeter />'), hub.indexOf('disconnect-section'));
  assert.doesNotMatch(heartsSection, /companion_revoke/);
});

test('adventurer wardrobe hides event pieces and has no Seasonal tab', () => {
  assert.match(read('components/AdventurerCosmeticTrack.tsx'), /item\.grantKind !== 'event' \|\| worn\.has\(item\.id\)/);
  const rows = ADVENTURER_COSMETICS.filter((item) => item.grantKind !== 'event');
  assert.ok(rows.length > 0);
  assert.ok(!wardrobeCategoryTabs(rows.map((item) => ({ ...item, owned: true }))).some((tab) => tab.id === 'seasonal'));
});

test('status pill steps aside on phones while the wardrobe tab row is on screen', () => {
  const css = read('app/polish.css');
  assert.match(css, /@media \(max-width: 719px\)[^}]*\.shell:has\(\.wardrobe-cats\) \.nav-status-slot \{ display: none; \}/s);
});

test('pieces sort by unlock level, then name, regardless of state', () => {
  const items = [
    { id: 'x', label: 'Cloak', unlockLevel: 14, wearSlot: 'torso', owned: true, worn: true },
    { id: 'y', label: 'Tunic', unlockLevel: 6, wearSlot: 'legs', owned: true },
    { id: 'z', label: 'Boots', unlockLevel: 8, wearSlot: 'feet', owned: false },
    { id: 'w', label: 'Apron', unlockLevel: 6, wearSlot: 'torso', owned: false },
  ];
  assert.deepEqual(sortItems(items).map((i) => i.id), ['w', 'y', 'z', 'x']);
  assert.deepEqual(filterItems(items).map((i) => i.id), ['w', 'y', 'z', 'x']);
  const levels = ADVENTURER_COSMETICS.filter((i) => i.grantKind !== 'event');
  const sorted = sortItems(levels.map((i) => ({ ...i, owned: true })));
  for (let i = 1; i < sorted.length; i += 1) assert.ok(sorted[i - 1].unlockLevel <= sorted[i].unlockLevel);
});
