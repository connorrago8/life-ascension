import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { ADVENTURER_COSMETICS } from '../lib/adventurerCosmetics.ts';
import { PASS_TIERS } from '../lib/companionPass.ts';
import { WEAR_SLOT_BY_ID } from '../lib/cosmeticLayers.ts';
import { SEASON_EVENTS, SEASON_QUESTS, eventAt, inEventWindow } from '../lib/seasonEvents.ts';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const at = (iso) => new Date(iso);

test('twelve seasonal events and sixty quests stay off the original catalogs', () => {
  assert.equal(SEASON_EVENTS.length, 12);
  assert.equal(SEASON_QUESTS.length, 60);
  assert.equal(new Set(SEASON_QUESTS.map((quest) => quest.key)).size, 60);
  for (const event of SEASON_EVENTS) {
    const rows = SEASON_QUESTS.filter((quest) => quest.eventKey === event.key);
    assert.deepEqual(rows.map((quest) => quest.role), ['connor_solo', 'connor_solo', 'izzy_own', 'izzy_activity', 'couple']);
  }
  const ids = SEASON_EVENTS.map((event) => event.id);
  assert.equal(new Set(ids).size, 12);
  assert.ok(ids.every((id) => id.startsWith('evt-')));
  const originalIzzy = PASS_TIERS.filter((tier) => tier.grantKind !== 'event');
  const originalConnor = ADVENTURER_COSMETICS.filter((tier) => tier.grantKind !== 'event');
  assert.equal(originalIzzy.length, 27);
  assert.equal(originalConnor.length, 25);
  for (const id of ids) {
    assert.equal(originalIzzy.some((tier) => tier.id === id), false);
    assert.equal(originalConnor.some((tier) => tier.id === id), false);
    assert.equal(WEAR_SLOT_BY_ID.companion[id].wearSlot, SEASON_EVENTS.find((event) => event.id === id).wearSlot);
  }
  assert.equal(WEAR_SLOT_BY_ID.companion['evt-signal-thread-scarf'].wearSlot, 'neckwear');
  assert.equal(inEventWindow(at('2026-01-05T10:59:00Z'), 1, 2026), false);
  assert.equal(inEventWindow(at('2026-01-05T11:00:00Z'), 1, 2026), true);
  assert.equal(inEventWindow(at('2026-01-19T10:59:00Z'), 1, 2026), true);
  assert.equal(inEventWindow(at('2026-01-19T11:00:00Z'), 1, 2026), false);
  assert.equal(inEventWindow(at('2026-03-05T11:00:00Z'), 3, 2026), true);
  assert.equal(inEventWindow(at('2026-03-19T10:00:00Z'), 3, 2026), false);
  assert.equal(inEventWindow(at('2026-12-05T11:00:00Z'), 12, 2026), true);
  assert.equal(inEventWindow(at('2026-12-19T11:00:00Z'), 12, 2026), false);
  assert.equal(eventAt(at('2026-12-05T11:00:00Z'))?.key, 'long_night');
  assert.equal(SEASON_EVENTS.find((event) => event.id === 'evt-veilfall-mantle').rarity, 'legendary');
  const card = read('components/events/SeasonEventCard.tsx');
  assert.doesNotMatch(card, /\bxp\b/i);
  assert.doesNotMatch(card, /lib\/finance|lib\/nutrition|appleHealth/);
});
