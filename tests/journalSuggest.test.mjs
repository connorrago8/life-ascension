import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { suggestCards, classify } from '../lib/journal/suggest/parse.ts';
import { parsePlanList, parsePlan, findDate } from '../lib/plans/dates.ts';
import { PLAN_CONFIG } from '../lib/plans/config.ts';
import { gameDayParts } from '../lib/questStreak.ts';

const SAMPLE = "Good morning. I went to practice golf today and Izzy went to the gym! We both plan on showering and brushing our teeth(: drink 1 glass of water at the simulator for golf now getting packages and Izzy gonna make breakfast and we kiss. Later today we have 2 Christmas's party so need to plan an outfit together. Will follow up later";
const base = { today: '2026-12-12', partnerName: 'Izzy', bonded: true, canCredit: true, openQuests: [] };
const cards = (text, extra = {}) => suggestCards({ ...base, ...extra, text });
const byKind = (list, kind) => list.filter(c => c.kind === kind).map(c => c.title);

test('sample entry gives the expected cards', () => {
  const out = cards(SAMPLE);
  assert.deepEqual(byKind(out, 'done_new'), ['Practice golf']);
  assert.deepEqual(byKind(out, 'credit'), ['Went to the gym']);
  assert.deepEqual(byKind(out, 'todo'), ['Shower & brush teeth', 'Drink water', 'Get the packages']);
  assert.equal(out.find(c => c.title === 'Shower & brush teeth').both, true);
  assert.deepEqual(byKind(out, 'send'), ['Plan an outfit for Christmas parties together']);
  const plan = out.find(c => c.kind === 'plan');
  assert.equal(plan.title, 'Christmas parties');
  assert.equal(plan.date, '2026-12-12');
  assert.equal(plan.both, true);
  assert.ok(!out.some(c => /breakfast/i.test(c.title)), 'Izzy gonna make breakfast is never credited or assigned');
  assert.ok(!out.some(c => /follow up|kiss/i.test(c.title)));
});

test('sample entry matches a real open quest first', () => {
  const out = cards(SAMPLE, { openQuests: [{ quest_id: 'q1', title: 'Golf range session', due_date: '2026-12-12' }, { quest_id: 'q2', title: 'Drink 8 glasses of water', due_date: '2026-12-12' }] });
  const done = out.find(c => c.kind === 'complete');
  assert.equal(done.questId, 'q1');
  assert.ok(!out.some(c => c.kind === 'done_new'));
  assert.ok(!byKind(out, 'todo').includes('Drink water'), 'already on the board, no duplicate to-do');
});

test('negation never makes a card', () => {
  assert.deepEqual(cards("I didn't go to the gym. Izzy didn't do the dishes."), []);
  assert.deepEqual(cards('I never showered lol'), []);
});

test('mixed tenses: done stays done, plans stay to-dos', () => {
  const out = cards('I cleaned the kitchen but I need to do laundry later');
  assert.deepEqual(byKind(out, 'done_new'), ['Clean up']);
  assert.deepEqual(byKind(out, 'todo'), ['Do laundry']);
  assert.deepEqual(cards('I will go to the gym').map(c => c.kind), ['todo']);
});

test('Izzy versus me, pronouns and no-credit cases', () => {
  assert.deepEqual(byKind(cards('She went for a walk'), 'credit'), ['Went for a walk']);
  assert.deepEqual(byKind(cards('My partner cooked dinner'), 'credit'), ['Cooked dinner']);
  assert.deepEqual(cards('Izzy went to the gym', { canCredit: false }), [], 'no credit card without the give-credit flow');
  assert.deepEqual(cards('Izzy is gonna go to the gym'), []);
  // Izzy's journal in reverse: Connor is the partner, "he" means Connor.
  const izzy = cards('Connor went golfing and I went to yoga', { partnerName: 'Connor', canCredit: false });
  assert.deepEqual(izzy.map(c => [c.kind, c.title]), [['done_new', 'Go to the gym']]);
  const unbonded = cards('We both need to shower', { bonded: false });
  assert.equal(unbonded[0].both, false);
});

test('a follow-up entry reuses the same keys so the UI can hide confirmed cards', () => {
  const first = cards(SAMPLE).map(c => c.key);
  const again = cards('Update: I went to practice golf again and need to drink water').map(c => c.key);
  assert.ok(again.every(k => first.includes(k)));
});

test('classify keeps subject and tense through "and" clauses', () => {
  const c = classify('We both plan on showering and brushing our teeth', 'Izzy');
  assert.deepEqual(c.map(x => [x.subject, x.tense]), [['both', 'todo'], ['both', 'todo']]);
});

test('plan list parses dates, times, titles and who', () => {
  const { plans, skipped } = parsePlanList("Sat 12/19 Christmas party 7pm\nDec 24 dinner at mom's\nnext Friday golf with Mike 9am\nFriday, December 18, 2026 7:00 – 9:00pm Ugly sweater party\ntomorrow we have brunch at 11:30am; 1/2 dentist appt\nhello", '2026-12-12');
  assert.deepEqual(plans.map(p => [p.date, p.time, p.title, p.shared]), [
    ['2026-12-19', '19:00', 'Christmas party', false],
    ['2026-12-24', null, "Dinner at mom's", false],
    ['2026-12-18', '09:00', 'Golf with Mike', false],
    ['2026-12-18', '19:00', 'Ugly sweater party', false],
    ['2026-12-13', '11:30', 'Brunch', true],
    ['2027-01-02', null, 'Dentist appt', false],
  ]);
  assert.deepEqual(skipped, ['hello']);
});

test('relative dates follow the Chicago game day (5 AM boundary)', () => {
  // 4:30 AM Chicago on Sat Dec 12 is still game day Fri Dec 11.
  const early = gameDayParts(new Date('2026-12-12T10:30:00Z')).date;
  assert.equal(early, '2026-12-11');
  assert.equal(parsePlan('tomorrow dinner', early).date, '2026-12-12');
  const later = gameDayParts(new Date('2026-12-12T11:30:00Z')).date;
  assert.equal(later, '2026-12-12');
  assert.equal(parsePlan('tomorrow dinner', later).date, '2026-12-13');
  assert.equal(findDate('next monday', '2026-12-14').date, '2026-12-21');
  assert.equal(findDate('friday', '2026-12-18').date, '2026-12-18');
  assert.equal(parsePlan('Jan 3 brunch', '2026-12-12').date, '2027-01-03');
});

test('plan XP stays in step with the server config and the SQL stays safe', () => {
  const sql = readFileSync(new URL('../supabase/migrations/202612120010_journal_cards_plans.sql', import.meta.url), 'utf8');
  assert.match(sql, new RegExp("'xpDidIt', " + PLAN_CONFIG.xpDidIt + '\\b'));
  assert.match(sql, /enable row level security/);
  assert.ok(!/\b(pet|cat|treat|paw|litter)\b/i.test(sql));
  assert.ok(readFileSync(new URL('../supabase/rollbacks/202612120010_journal_cards_plans_down.sql', import.meta.url), 'utf8').includes('drop table if exists public.planned_activities'));
});
