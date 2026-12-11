import assert from 'node:assert/strict';
import test from 'node:test';
import {dateSlot, draftSlot, dateLabel} from '../lib/dateNightSchedule.ts';
test('explicit date stays exact, even multiple weeks from now', () => {
  assert.deepEqual(draftSlot({date:'2026-12-25',weekday:5,hour:19,minute:0}, new Date('2026-12-08T12:00:00Z')), {date:'2026-12-25',time:'19:00'});
});
test('calendar slots use Central time, not the 5am game-day rollover', () => {
  assert.deepEqual(dateSlot(new Date('2026-12-09T05:30:00Z')), {date:'2026-12-08',time:'23:30'});
  assert.deepEqual(draftSlot({weekday:2,hour:19,minute:0},new Date('2026-12-09T05:30:00Z')), {date:'2026-12-15',time:'19:00'});
  assert.match(dateLabel('2026-12-09T05:30:00Z'),/Tue, Dec 8, 11:30 PM CST/);
});
