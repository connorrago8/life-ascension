import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import {
  COMPANION_NAV,
  activityReceiptMessage,
  companionLeaves,
  companionRedirect,
  companionTrackVisible,
  izzyTutorialAlreadySeen,
  postLogPath,
  visibleMoreHrefs,
} from '../lib/companionAccess.ts';
import { NAV_ITEMS } from '../lib/nav.ts';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const moreHrefs = ['/specialists', '/izzy', '/more/history', '/settings/api-keys', '/settings/apple-health', '/settings/wellness', '/more/rewards'];

test('a companion does not see Connor private tracks or their routes', () => {
  for (const id of ['health', 'finance', 'pharmacy']) assert.equal(companionTrackVisible('companion', id), false);
  assert.equal(companionTrackVisible('companion', 'personal'), true);
  assert.equal(companionTrackVisible('adventurer', 'finance'), true);
  for (const path of ['/health', '/health/sleep', '/finance', '/finance/import', '/specialists', '/settings/api-keys', '/settings/apple-health', '/settings/wellness']) {
    assert.equal(companionRedirect(path, 'companion'), '/');
    assert.equal(companionRedirect(path, 'adventurer'), null);
  }
  assert.equal(companionLeaves('/more', 'companion'), false);
  assert.equal(companionLeaves('/more/history', 'companion'), false);
  assert.deepEqual(visibleMoreHrefs('companion', moreHrefs), ['/izzy', '/more/history', '/more/rewards']);
  assert.deepEqual(visibleMoreHrefs('adventurer', moreHrefs), moreHrefs);
  const board = read('components/ascension/CategoryBoard.tsx');
  assert.match(board, /companionTrackVisible/);
  assert.doesNotMatch(board, /alter policy|create policy/i);
});

test('her bottom nav adds History and renames the fourth tab to Together', () => {
  assert.deepEqual(COMPANION_NAV.map((item) => item.label), ['Home', 'Quests', 'Character', 'House', 'Together', 'History']);
  assert.equal(COMPANION_NAV.find((item) => item.label === 'History')?.href, '/more/history');
  assert.equal(COMPANION_NAV.find((item) => item.label === 'Together')?.href, '/izzy');
  assert.deepEqual(NAV_ITEMS.map((item) => item.label), ['Home', 'Quests', 'Character', 'Play', 'Izzy']);
  const nav = read('app/components/AppNav.tsx');
  assert.match(nav, /COMPANION_NAV/);
  assert.match(nav, /NAV_ITEMS/);
});

test('saving a log sends her home with the confirmed XP and leaves Connor on history', () => {
  assert.equal(postLogPath('companion'), '/');
  assert.equal(postLogPath('adventurer'), '/more/history');
  assert.equal(activityReceiptMessage({ xpAwarded: 10, already: false }), 'This activity earned 10 XP.');
  assert.equal(activityReceiptMessage({ xpAwarded: 0, already: true }), 'Already logged for this game day.');
  const log = read('app/(app)/log/page.tsx');
  const home = read('app/(app)/companion/home/page.tsx');
  assert.match(log, /postLogPath/);
  assert.match(log, /COMPANION_LOG_RECEIPT_KEY/);
  assert.doesNotMatch(log, /router\.push\('\/more\/history'\)/);
  assert.match(home, /activityReceiptMessage/);
  assert.doesNotMatch(home, /CosmeticLevelUp/);
  assert.match(read('app/components/AppShell.tsx'), /<LevelUpReveal \/>/);
  assert.doesNotMatch(home, /equip_|set_equipped|auto-equip/);
  assert.match(read('components/CosmeticLevelUp.tsx'), /Nothing equips itself|onClose/);
});

test('the first-login tutorial uses the same once-only flag on Home', () => {
  assert.equal(izzyTutorialAlreadySeen('izzy', null, null), false);
  assert.equal(izzyTutorialAlreadySeen('izzy', 'izzy', null), true);
  assert.equal(izzyTutorialAlreadySeen('izzy', null, '2026-12-05T00:00:00Z'), true);
  const home = read('app/(app)/companion/home/page.tsx');
  const story = read('components/companion/IzzyStoryTutorial.tsx');
  assert.match(home, /IzzyStoryTutorial/);
  assert.match(story, /IZZY_TUTORIAL_STORAGE_KEY/);
  assert.match(story, /Your story starts here, Izzy\./);
  assert.match(story, /izzy_seen_at/);
});
