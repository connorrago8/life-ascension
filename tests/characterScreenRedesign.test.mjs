import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { loadTs } from './helpers/bundleTs.mjs';

const xp = await loadTs('../../lib/character/xpDays.ts');
const stats = await loadTs('../../lib/character/statBars.ts');
const gear = await loadTs('../../lib/character/gearRow.ts');
const well = await loadTs('../../lib/character/wellnessStatus.ts');
const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');

// 2026-12-12 10:00 Chicago (CST, UTC-6) = 16:00Z. Game day starts at 5 AM Chicago.
const NOW = new Date('2026-12-12T16:00:00Z');
const at = (iso, amount = 10, id = iso) => ({ id, amount, kind: 'quest', at: iso });

test('XP groups by 5 AM Chicago game day, not by calendar date or UTC', () => {
  const days = xp.groupXpByGameDay([
    at('2026-12-12T15:00:00Z', 10, 'a'),   // 9 AM Dec 12 -> Dec 12
    at('2026-12-12T11:30:00Z', 10, 'b'),   // 5:30 AM Dec 12 -> Dec 12
    at('2026-12-12T10:59:00Z', 5, 'c'),    // 4:59 AM Dec 12 -> still Dec 11
    at('2026-12-12T03:27:48Z', 10, 'd'),   // 9:27 PM Dec 11 -> Dec 11
    at('2026-12-09T20:00:00Z', 7, 'e'),    // Dec 9
  ], NOW);
  assert.deepEqual(days.map((d) => [d.gameDay, d.label, d.total, d.quests]), [
    ['2026-12-12', 'Today', 20, 2],
    ['2026-12-11', 'Yesterday', 15, 2],
    ['2026-12-09', 'Dec 9', 7, 1],
  ]);
});

test('XP before 5 AM still counts as the previous game day for Today', () => {
  const early = new Date('2026-12-12T09:00:00Z'); // 3 AM Chicago, game day is still Dec 11
  const days = xp.groupXpByGameDay([at('2026-12-12T08:00:00Z', 10, 'a')], early);
  assert.equal(days[0].gameDay, '2026-12-11');
  assert.equal(days[0].label, 'Today');
});

test('Lights Out uses its own game day, never double counts quests, and ignores bad rows', () => {
  const days = xp.groupXpByGameDay([
    { id: 'n1', amount: 5, kind: 'lights-out', gameDay: '2026-12-11' },
    at('2026-12-11T20:00:00Z', 10, 'q1'),
    { id: 'bad1', amount: -3, kind: 'quest', at: '2026-12-11T20:00:00Z' },
    { id: 'bad2', amount: 0, kind: 'quest', at: '2026-12-11T20:00:00Z' },
    { id: 'bad3', amount: 4, kind: 'quest', at: 'not-a-date' },
    { id: 'bad4', amount: 4, kind: 'quest' },
  ], NOW);
  assert.equal(days.length, 1);
  assert.deepEqual([days[0].total, days[0].quests, days[0].lightsOut], [15, 1, true]);
  assert.equal(xp.xpDayDetail(days[0]), '1 quest · Lights Out');
  assert.deepEqual(xp.groupXpByGameDay([], NOW), []);
});

test('day labels: Today, Yesterday, then a short date across a month and year boundary', () => {
  assert.equal(xp.dayLabel('2027-01-01', '2027-01-01'), 'Today');
  assert.equal(xp.dayLabel('2026-12-31', '2027-01-01'), 'Yesterday');
  assert.equal(xp.dayLabel('2026-12-30', '2027-01-01'), 'Dec 30');
  assert.equal(xp.XP_DAYS_VISIBLE, 3);
});

test('stat bars: unspent points are a friendly empty state, not zeros that look broken', () => {
  const none = stats.statBarModel({}, 4);
  assert.equal(none.empty, true);
  assert.equal(none.spent, 0);
  assert.equal(none.total, 15); // 7 + 2 per level at Lv 4
  assert.equal(none.unspent, 15);
  assert.deepEqual(none.bars.map((b) => b.short), ['STR', 'AGI', 'INT', 'END', 'LCK']);
  assert.ok(none.bars.every((b) => b.percent === 0));
  assert.equal(stats.statHint(none), 'No stat points spent yet. You have 15 stat points to spend.');
  assert.equal(stats.statBarModel(null, 1).empty, true);
});

test('stat bars: real values fill the bar, scale grows with the top stat, and hints track what is left', () => {
  const m = stats.statBarModel({ strength: 5, agility: 2, intelligence: 0, endurance: 3, luck: '1' }, 2);
  assert.deepEqual(m.bars.map((b) => b.value), [5, 2, 0, 3, 1]);
  assert.equal(m.scaleMax, 10);
  assert.deepEqual(m.bars.map((b) => b.percent), [50, 20, 0, 30, 10]);
  assert.equal(m.empty, false);
  assert.equal(m.spent, 11);
  assert.equal(m.unspent, 0); // 7 + 4 = 11 points at Lv 2
  assert.equal(stats.statHint(m), null);
  const big = stats.statBarModel({ strength: 23 }, 15);
  assert.equal(big.scaleMax, 25);
  assert.equal(big.bars[0].percent, 92);
  assert.equal(stats.statHint(stats.statBarModel({ strength: 1 }, 1)), '8 stat points left to spend.');
  assert.equal(stats.statHint(stats.statBarModel({ strength: 8 }, 1)), '1 stat point left to spend.');
  // Junk never makes a negative or NaN bar.
  const junk = stats.statBarModel({ strength: -4, agility: 'x', luck: Infinity }, 1);
  assert.ok(junk.bars.every((b) => b.value === 0 && b.percent === 0));
});

test('gear row: six slots, same unlock levels, locked slots read "Lv N"', () => {
  const row = gear.gearRowView({ level: 4, ownedItemIds: [], equippedItemIds: [], itemNames: { armor: 'Rusty Armor', weapon: 'Rusty Sword' } });
  assert.deepEqual(row.map((s) => s.key), ['headwear', 'armor', 'shield', 'weapon', 'cloak', 'companion']);
  assert.deepEqual(row.map((s) => s.state), ['empty', 'equipped', 'locked', 'equipped', 'locked', 'locked']);
  assert.deepEqual(row.filter((s) => s.state === 'locked').map((s) => s.caption), ['Lv 5', 'Lv 10', 'Lv 15']);
  assert.deepEqual(row.filter((s) => s.state !== 'locked').map((s) => s.caption), ['Headwear', 'Armor', 'Weapon']);
  assert.equal(row[0].itemName, 'Empty');
  assert.equal(row[1].itemName, 'Rusty Armor');
  assert.equal(row[2].unlocked, false);
});

test('gear row: an earned but unequipped item makes a glowing "new" slot; equipping clears it', () => {
  const owned = ['ashen-hood'];
  const fresh = gear.gearRowView({ level: 4, ownedItemIds: owned, equippedItemIds: [], itemNames: {} });
  assert.equal(fresh[0].state, 'new');
  assert.equal(fresh[0].isNew, true);
  assert.equal(fresh.filter((s) => s.isNew).length, 1);
  const worn = gear.gearRowView({ level: 4, ownedItemIds: owned, equippedItemIds: owned, itemNames: { headwear: 'Ashen Hood' } });
  assert.equal(worn[0].state, 'equipped');
  assert.equal(worn[0].isNew, false);
  const lowLevel = gear.gearRowView({ level: 2, ownedItemIds: owned, equippedItemIds: [], itemNames: {} });
  assert.equal(lowLevel[0].isNew, true);
  assert.equal(lowLevel[0].caption, 'Lv 3');
  assert.equal(gear.gearRowView({ level: null, ownedItemIds: null, equippedItemIds: null, itemNames: {} })[1].state, 'locked');
});

const OURA_ROW = { connector: 'oura', label: 'Oura', connected: true, status: 'ok', last_synced_at: '2026-12-12T02:15:35.895071+00:00', last_attempt_at: '2026-12-12T02:15:35Z', error: null };
const APPLE_OFF = { connector: 'apple_health', label: 'Apple Health', connected: false, status: 'not_connected', last_synced_at: null, error: null };
const MONARCH = { connector: 'monarch', label: 'Monarch', connected: true, status: 'ok', last_synced_at: '2026-12-12T02:15:35Z', error: null };

test('wellness: an Oura-only account is connected (the old card said "Not connected yet")', () => {
  const s = well.wellnessStatus({ overview: [OURA_ROW, APPLE_OFF], wellnessRows: [], ouraRows: [] });
  assert.equal(s.connected, true);
  assert.deepEqual(s.sources.map((x) => [x.connector, x.state]), [['oura', 'ok']]);
  assert.equal(s.reading, null);
  assert.equal(well.sourceLine(s.sources[0]), 'Oura · synced Dec 11, 8:15 PM CT');
});

test('wellness: not connected only when no health source and no reading exists; Monarch does not count', () => {
  assert.deepEqual(well.wellnessStatus({ overview: [APPLE_OFF, { ...OURA_ROW, connected: false, status: 'not_connected' }], wellnessRows: [], ouraRows: [] }), { connected: false });
  assert.deepEqual(well.wellnessStatus({ overview: [MONARCH], wellnessRows: [], ouraRows: [] }), { connected: false });
  assert.deepEqual(well.wellnessStatus({ overview: null, wellnessRows: null, ouraRows: undefined }), { connected: false });
  assert.deepEqual(well.wellnessStatus({ overview: 'oops', wellnessRows: [{}], ouraRows: [{}] }), { connected: false });
});

test('wellness: the Apple Health Shortcut alone still counts as connected, as before', () => {
  const s = well.wellnessStatus({ overview: [], wellnessRows: [{ reading_date: '2026-12-10', sleep_hours: '7.25', steps: 9100 }], ouraRows: [] });
  assert.equal(s.connected, true);
  assert.equal(s.sources[0].connector, 'apple_health');
  assert.deepEqual(s.reading, { date: '2026-12-10', sleepHours: 7.25, steps: 9100, from: 'apple_health' });
  assert.equal(well.wellnessStatus({ overview: [], wellnessRows: [{ reading_date: '2026-12-10' }], ouraRows: [] }).connected, false);
});

test('wellness: the newest night wins, and steps come from Apple Health for the same day', () => {
  const ouraRows = [{ game_day: '2026-12-11', total_sleep_seconds: 27000, sleep_score: 80 }, { game_day: '2026-12-10', total_sleep_seconds: 20000, sleep_score: 70 }];
  const newer = well.wellnessStatus({ overview: [OURA_ROW], wellnessRows: [{ reading_date: '2026-12-10', sleep_hours: 6, steps: 4000 }], ouraRows });
  assert.deepEqual(newer.reading, { date: '2026-12-11', sleepHours: 7.5, steps: null, from: 'oura' });
  const same = well.wellnessStatus({ overview: [OURA_ROW], wellnessRows: [{ reading_date: '2026-12-11', sleep_hours: 6, steps: 4000 }], ouraRows });
  assert.deepEqual(same.reading, { date: '2026-12-11', sleepHours: 7.5, steps: 4000, from: 'oura' });
  assert.deepEqual(well.readingSummary(same.reading), { sleep: '7 h 30 min', steps: '4,000', date: 'Fri, Dec 11' });
});

test('wellness: pending and error states say so, with friendly copy and no fake sync time', () => {
  const pending = well.wellnessStatus({ overview: [{ ...OURA_ROW, status: 'pending', last_synced_at: null }], wellnessRows: [], ouraRows: [] });
  assert.equal(well.sourceLine(pending.sources[0]), 'Oura · waiting for the first sync');
  const broken = well.wellnessStatus({ overview: [{ ...OURA_ROW, status: 'error', error: 'sign_in_required' }], wellnessRows: [], ouraRows: [] });
  assert.equal(broken.sources[0].state, 'error');
  assert.equal(well.sourceLine(broken.sources[0]), 'Oura · Reconnect needed.');
  assert.equal(well.errorCopy('weird'), 'Sync failed.');
  assert.equal(well.formatSyncedAt('nope'), null);
  assert.equal(well.formatSyncedAt(null), null);
});

test('wellness: the card reads the connector overview and Oura sleep, never a token table', () => {
  const loader = read('lib/character/loadWellness.ts');
  assert.match(loader, /rpc\('connector_sync_overview'\)/);
  assert.match(loader, /from\('oura_sleep_days'\)/);
  assert.match(loader, /from\('wellness_readings'\)/);
  assert.doesNotMatch(loader, /oura_connections|access_ciphertext|refresh_ciphertext/);
});

test('copy stays generic: no pet wording in the Character screen files', () => {
  const files = ['lib/character/gearRow.ts', 'lib/character/statBars.ts', 'components/character/GearRow.tsx', 'components/character/GearIcon.tsx', 'components/character/CharacterHero.tsx', 'app/character.css'];
  for (const file of files) assert.doesNotMatch(read(file), /\b(cat|kitten|kitty|pet|pets|treat|treats|paw|paws|litter|meow)\b/i, file);
});
