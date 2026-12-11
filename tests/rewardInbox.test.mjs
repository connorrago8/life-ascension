import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { connorReward, rewardSeen, sentStatusLabel } from '../lib/izzySentQuests.ts';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');

test('Connor never sees an offered reward', () => {
  assert.equal(sentStatusLabel('accepted'), "On Connor's board");
  assert.equal(sentStatusLabel('completed'), 'Connor finished your quest.');
  assert.equal(connorReward({ status: 'offered', body: 'secret' }), null);
  assert.deepEqual(connorReward({ status: 'earned', body: 'a note' }), { status: 'earned', body: 'a note' });
  assert.equal(rewardSeen('a', ['a']), true);
  const inbox = read('components/companion/RewardInbox.tsx');
  const reveal = read('components/RewardReveal.tsx');
  const board = read('components/companion/QuestBoard.tsx');
  assert.match(inbox, /Only you can see these until Connor finishes the quest/);
  assert.match(reveal, /No XP\. Just from Izzy\./);
  assert.doesNotMatch(`${inbox}\n${reveal}`, /\$|purchase|buy /i);
  assert.doesNotMatch(`${inbox}\nlib`, /lib\/finance|lib\/nutrition|appleHealth/);
  assert.match(board, /reward\?/);
  assert.doesNotMatch(board, /rewardText &&/);
});
