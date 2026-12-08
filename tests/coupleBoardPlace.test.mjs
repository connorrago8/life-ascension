import assert from 'node:assert/strict';
import test from 'node:test';
import { coupleAwardAgain, coupleBoardPlace } from '../lib/coupleQuestView.ts';
import { showsCompleteButton } from '../lib/ascension/missedBoard.ts';

const shared = { id: 'walk', title: 'Walk', description: null, cadence: 'weekly', dueAt: null, awarded: false };

test('Connor’s finished half leaves his board while Izzy’s half stays open', () => {
  const connor = coupleBoardPlace({ ...shared, myDone: true, partnerDone: false });
  const izzy = coupleBoardPlace({ ...shared, myDone: false, partnerDone: true });
  assert.deepEqual(connor, { status: 'completed', place: 'history' });
  assert.equal(showsCompleteButton(connor.place, connor.status), false);
  assert.deepEqual(izzy, { status: 'available', place: 'current' });
  assert.equal(showsCompleteButton(izzy.place, izzy.status), true);
});

test('refreshing a couple award does not pay again', () => {
  assert.equal(coupleAwardAgain({ awarded: true, already: false }), 1);
  assert.equal(coupleAwardAgain({ awarded: false, already: true }), 0);
  assert.equal(coupleAwardAgain({ awarded: true, already: true }), 0);
  assert.equal(coupleAwardAgain(null), 0);
});
