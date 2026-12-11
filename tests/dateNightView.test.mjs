import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { DATE_NIGHT_IDEAS } from '../lib/dateNightIdeas.ts';
import { datePlanError, filterIdeas, nextDate, planState } from '../lib/dateNightView.ts';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');

test('date filters combine without mutating the idea list', () => {
  const before = DATE_NIGHT_IDEAS.map((idea) => idea.id).join(',');
  const homeEvenings = filterIdeas(DATE_NIGHT_IDEAS, { cost: '$', duration: 'evening', setting: 'home' });
  assert.ok(homeEvenings.length > 0);
  assert.ok(homeEvenings.every((idea) => idea.cost === '$' && idea.duration === 'evening' && idea.setting === 'home'));
  assert.equal(DATE_NIGHT_IDEAS.map((idea) => idea.id).join(','), before);
  assert.equal(DATE_NIGHT_IDEAS.slice(0, 30).length, 30);
  assert.equal(DATE_NIGHT_IDEAS.length, 50);
  assert.equal(DATE_NIGHT_IDEAS[29].title, 'Plan a dream trip');
  const rainy = filterIdeas(DATE_NIGHT_IDEAS, { cost: null, duration: null, setting: null, rainy: true });
  assert.deepEqual(rainy.map((idea) => idea.id), [31, 32, 35, 37]);
  assert.ok(DATE_NIGHT_IDEAS.slice(30, 40).every((idea) => idea.setting === 'home'));
});

test('next date is the earliest agreed future night', () => {
  const rows = [
    { id: 'past', title: 'Past', dueAt: '2026-12-01T00:00:00Z', planStatus: 'agreed' },
    { id: 'later', title: 'Later', dueAt: '2026-12-20T00:00:00Z', planStatus: 'agreed' },
    { id: 'soon', title: 'Soon', dueAt: '2026-12-10T00:00:00Z', planStatus: 'agreed' },
    { id: 'no', title: 'Declined', dueAt: '2026-12-08T00:00:00Z', planStatus: 'declined' },
  ];
  assert.equal(planState(rows[3]), 'declined');
  assert.equal(nextDate(rows, '2026-12-07T00:00:00Z')?.id, 'soon');
  assert.equal(datePlanError('Duplicate title', 'Izzy'), 'You already have a date with that name.');
  assert.equal(datePlanError('Invalid date night', 'Izzy'), 'That plan needs a weekday, a time, and 1 to 5 activities.');
  assert.equal(datePlanError('Date not agreed yet', 'Izzy'), 'Waiting for Izzy to accept.');
});

test('the planner is shared and the date cards stay free of finance and amounts', () => {
  const panel = read('components/quests/TogetherQuestPanel.tsx');
  const page = read('app/(app)/companion/page.tsx');
  const plans = read('components/couple/DatePlans.tsx');
  const planner = read('components/couple/DatePlanner.tsx');
  assert.match(panel, /DatePlanner/);
  assert.match(page, /DatePlanner/);
  assert.match(page, /DatePlans/);
  assert.match(page, /GoalsPanel/);
  assert.match(planner, /Rainy day/);
  assert.match(panel, /CoupleQuestBrowser/);
  assert.match(read('app/(app)/quests/companionship/page.tsx'), /CoupleQuestBrowser/);
  for (const source of [plans, planner, read('lib/dateNightView.ts')]) {
    assert.doesNotMatch(source, /lib\/finance|lib\/nutrition|appleHealth/);
  }
  assert.doesNotMatch(plans, /\bxp\b/i);
});

test('date proposals are editable and only sent explicitly; both roles get neutral response controls', () => {
  const offer = read('components/couple/DateNightOffer.tsx');
  const plans = read('components/couple/DatePlans.tsx');
  const planner = read('components/couple/DatePlanner.tsx');
  assert.match(offer, /couple_create_date_night_at/);
  assert.match(offer, /Send proposal/);
  assert.match(offer, /type="date"/);
  assert.match(offer, /not a booking/);
  assert.match(planner, /Review idea/);
  assert.doesNotMatch(planner, /couple_choose_date_idea/);
  assert.match(plans, /Pass for now/);
  assert.match(plans, /Suggest another time/);
  assert.match(plans, /Previously agreed/);
  assert.deepEqual(DATE_NIGHT_IDEAS.slice(40).map(i => i.id), [41,42,43,44,45,46,47,48,49,50]);
});
