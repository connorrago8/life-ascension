import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { openReceived } from '../lib/partnerInbox.ts';

const me = 'izzy-id';
const rows = [
  { id: 'a', title: 'Plan an outfit for Christmas parties together', status: 'accepted', due_on: '2026-12-12', quest_id: 'q1', cadence: 'daily', from_user: 'connor-id' },
  { id: 'b', title: 'Sent by me', status: 'accepted', due_on: '2026-12-12', quest_id: 'q2', cadence: 'daily', from_user: me },
  { id: 'c', title: 'Done one', status: 'completed', due_on: '2026-12-12', quest_id: 'q3', cadence: 'daily', from_user: 'connor-id' },
  { id: 'd', title: 'Old one', status: 'accepted', due_on: '2026-12-01', quest_id: 'q4', cadence: 'daily', from_user: 'connor-id' },
  { id: 'e', title: 'Book dinner', status: 'sent', due_on: '2026-12-08', quest_id: 'q5', cadence: 'daily', from_user: 'connor-id' },
];

test('openReceived keeps open quests the partner sent me, inside the grace window', () => {
  assert.deepEqual(openReceived(rows, me, '2026-12-12').map(r => r.title), ['Book dinner', 'Plan an outfit for Christmas parties together']);
});

test('the toast stays on screen after a plan is marked', () => {
  const src = readFileSync(new URL('../components/plans/Plans.tsx', import.meta.url), 'utf8');
  assert.match(src, /if \(!due\.length && !toast\) return null;/);
  assert.match(src, /data-testid="plan-toast"/);
  const css = readFileSync(new URL('../components/plans/plans.css', import.meta.url), 'utf8');
  assert.match(css, /prefers-reduced-motion: reduce\) \{ \.pl-toast-pop \{ animation: none; \} \}/);
});
