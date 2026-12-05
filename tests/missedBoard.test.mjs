import assert from 'node:assert/strict';
import test from 'node:test';
import { shiftDate } from '../lib/ascension/dates.ts';
import {
  boardGameDay,
  companionNoticeVisible,
  dismissMissed,
  insideCompletionWindow,
  payOnce,
  placeOccurrence,
  rescheduleMissed,
  showsCompleteButton,
} from '../lib/ascension/missedBoard.ts';
import { gameDayParts, weekStart } from '../lib/questStreak.ts';

const today = '2026-11-26';

test('a repeating quest past the window shows only the current occurrence', () => {
  assert.equal(placeOccurrence({ cadence: 'daily', due: '2026-11-10', today, status: 'available' }), 'history');
  assert.equal(placeOccurrence({ cadence: 'daily', due: today, today, status: 'available' }), 'current');
  assert.equal(placeOccurrence({ cadence: 'daily', due: shiftDate(today, -1), today, status: 'available' }), 'history');
  assert.equal(placeOccurrence({ cadence: 'weekly', due: '2026-11-09', today, status: 'available' }), 'history');
  assert.equal(placeOccurrence({ cadence: 'weekly', due: weekStart(today), today, status: 'available' }), 'current');
  assert.equal(showsCompleteButton('history', 'available'), false);
  assert.equal(showsCompleteButton('current', 'available'), true);
});

test('a one-off is completable on day 2 and missed on day 3', () => {
  const day2 = shiftDate(today, -2);
  const day3 = shiftDate(today, -3);
  assert.equal(insideCompletionWindow(day2, today), true);
  assert.equal(placeOccurrence({ cadence: 'once', due: day2, today, status: 'available' }), 'current');
  assert.equal(showsCompleteButton('current', 'available'), true);
  assert.equal(placeOccurrence({ cadence: 'once', due: day3, today, status: 'available' }), 'missed');
  assert.equal(showsCompleteButton('missed', 'available'), false);
});

test('reschedule makes a missed quest due again and completion pays once', () => {
  const missed = { id: 'bowling', title: 'Bowling', due: '2026-11-13', status: 'available', fromCompanion: true };
  const moved = rescheduleMissed(missed, today, today);
  assert.equal(moved.xpAwarded, 0);
  assert.equal(moved.due, today);
  assert.equal(placeOccurrence({ cadence: 'once', due: moved.due, today, status: moved.status }), 'current');
  assert.equal(payOnce(false), 10);
  assert.equal(payOnce(true), 0);
});

test('dismiss keeps the history row and does not award or delete', () => {
  const missed = { id: 'bowling', title: 'Bowling', due: '2026-11-13', status: 'available', fromCompanion: false };
  const dismissed = dismissMissed(missed);
  assert.equal(dismissed.deleted, false);
  assert.equal(dismissed.status, 'dismissed');
  assert.equal(dismissed.id, missed.id);
  assert.equal(dismissed.xpAwarded, 0);
  assert.equal(placeOccurrence({ cadence: 'once', due: dismissed.due, today, status: dismissed.status }), 'history');
});

test('the board uses the 5 AM Chicago game day', () => {
  const before = new Date('2026-11-26T10:59:00Z');
  const at = new Date('2026-11-26T11:00:00Z');
  assert.equal(boardGameDay(before), gameDayParts(before).date);
  assert.equal(boardGameDay(before), '2026-11-25');
  assert.equal(boardGameDay(at), '2026-11-26');
  assert.equal(companionNoticeVisible({ viewer: 'companion', fromCompanion: true, notice: 'missed' }), 'missed');
  assert.equal(companionNoticeVisible({ viewer: 'companion', fromCompanion: true, notice: 'rescheduled' }), 'rescheduled');
  assert.equal(companionNoticeVisible({ viewer: 'other', fromCompanion: true, notice: 'missed' }), null);
  assert.equal(companionNoticeVisible({ viewer: 'companion', fromCompanion: false, notice: 'missed' }), null);
});
