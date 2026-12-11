import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { PROFILE_EMPTY, activeDaysThisWeek, activityWeekLine, favoriteGear, recentGear } from '../lib/izzyProfile.ts';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');

test('Izzy profile uses her week, recent gear, and a favorite fallback', () => {
  assert.equal(activityWeekLine(2), 'Active days this week: 2');
  assert.equal(activeDaysThisWeek(['2026-12-07', '2026-12-01', '2026-12-08'], '2026-12-07'), 2);
  assert.doesNotMatch(activityWeekLine(0), /streak/i);
  const gear = [
    { id: 'old', label: 'Old', unlockLevel: 2, unlockedAt: '2026-01-01', worn: true, wornAt: '2026-02-01' },
    { id: 'mid', label: 'Mid', unlockLevel: 4, unlockedAt: '2026-03-01' },
    { id: 'new', label: 'New', unlockLevel: 6, unlockedAt: '2026-04-01', worn: true, wornAt: '2026-05-01' },
    { id: 'newer', label: 'Newer', unlockLevel: 8, unlockedAt: '2026-06-01' },
  ];
  assert.deepEqual(recentGear(gear).map((item) => item.id), ['newer', 'new', 'mid']);
  assert.equal(favoriteGear(gear, null)?.id, 'new');
  assert.equal(favoriteGear(gear, 'old')?.id, 'old');
  assert.equal(PROFILE_EMPTY.badges, 'Your badges will appear here.');
  assert.equal(PROFILE_EMPTY.favorite, 'Choose a piece of gear.');
  const card = read('components/companion/IzzyProfileCard.tsx');
  const lib = read('lib/izzyProfile.ts');
  assert.match(card, /!readOnly && <Link href="\/companion\/history">View History<\/Link>/);
  assert.match(card, /!readOnly && favorite && onPin/);
  assert.doesNotMatch(`${card}\n${lib}`, /lib\/finance|lib\/nutrition|appleHealth/);
  assert.doesNotMatch(lib, /streak/i);
});
