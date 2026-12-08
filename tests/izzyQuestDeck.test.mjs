import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { IZZY_QUEST_DECK, resolveDeckDue } from '../lib/izzyQuestDeck.ts';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const card = (suggested) => IZZY_QUEST_DECK.find((row) => row.suggested === suggested) ?? { id: 'X', title: 'T', note: 'N', suggested };

test('the deck has fifteen cards and resolves Chicago dues', () => {
  assert.deepEqual(IZZY_QUEST_DECK.map((row) => row.id), Array.from({ length: 15 }, (_, index) => `D${String(index + 1).padStart(2, '0')}`));
  assert.equal(IZZY_QUEST_DECK[0].title, 'Take out the recycling');
  assert.equal(IZZY_QUEST_DECK[14].title, 'Write a sweet note');
  const wednesday = new Date('2026-12-03T01:57:00Z');
  const tonight = resolveDeckDue(card('Tonight 7:00 PM'), wednesday);
  assert.equal(tonight.ask, 'That time has passed. Tomorrow or no due date?');
  assert.match(tonight.note, /Suggested time: 7:00 PM/);
  const tomorrow = resolveDeckDue(card('Tomorrow 8:00 AM'), wednesday);
  assert.equal(tomorrow.date, '2026-12-03');
  assert.equal(tomorrow.passed, false);
  const friday = resolveDeckDue(card('Friday 6:00 PM'), wednesday);
  assert.equal(friday.date, '2026-12-04');
  const sunday = resolveDeckDue(card('Sunday 5:00 PM'), wednesday);
  assert.equal(sunday.date, '2026-12-06');
  const early = resolveDeckDue(card('Tonight 7:00 PM'), new Date('2026-12-03T10:30:00Z'));
  assert.equal(early.ask, 'That time has passed. Tomorrow or no due date?');
  const dst = resolveDeckDue(card('Friday 6:00 PM'), new Date('2026-03-11T22:00:00Z'));
  assert.equal(dst.date, '2026-03-13');
  const deck = read('components/companion/QuestDeck.tsx');
  const sent = read('components/companion/SentQuests.tsx');
  const board = read('components/companion/QuestBoard.tsx');
  assert.doesNotMatch(deck, /companion_send_quest_v2/);
  assert.match(deck, /onReview/);
  assert.doesNotMatch(`${deck}\n${sent}\n${board}`, /Accept|Not Right Now/);
  assert.match(sent, /Active/);
  assert.match(sent, /Completed/);
});
