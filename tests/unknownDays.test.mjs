import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { shiftDate } from '../lib/ascension/dates.ts';
import {
  NO_DATA_PROMPT,
  coverageFromDays,
  nextMasteryRun,
  noDataPromptVisible,
  nutritionDayEvidence,
  setbackStreak,
  unknownDayPrompts,
} from '../lib/ascension/dayEvidence.ts';
import { healthRecordWindow, manualLightsOutFromPrompt, priorLightsOutStreak } from '../lib/ascension/lightsOut.ts';
import { claimNoSpendDay, noSpendState, paymentPostedState, weekSpendingState } from '../lib/ascension/moneyQuests.ts';
import { NoDataPrompt } from '../components/ascension/NoDataPrompt.ts';
import { evaluateHealth, longestMetWeekRun } from '../lib/specialists/health.ts';
import { fireFromDays, gameDayParts } from '../lib/questStreak.ts';
import { questRowStreak } from '../lib/questRowStreak.ts';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const nights = (start, count) => Array.from({ length: count }, (_, index) => shiftDate(start, index));

test('three unsynced nights are not a setback', () => {
  const recorded = nights('2026-11-02', 12);
  const quiet = evaluateHealth({ gameDay: '2026-11-20', recordedNights: recorded });
  assert.equal(quiet.setback, false);
  assert.equal(quiet.action, 'keep');
  assert.equal(setbackStreak(['unknown', 'unknown', 'unknown']), 0);
  const missed = evaluateHealth({
    gameDay: '2026-11-20',
    recordedNights: recorded,
    missedNights: ['2026-11-17', '2026-11-18', '2026-11-19'],
  });
  assert.equal(missed.setback, true);
  assert.equal(missed.action, 'simplify');
  assert.equal(setbackStreak(['miss', 'miss', 'unknown']), 2);
  assert.equal(setbackStreak(['miss', 'miss', 'unknown', 'miss']), 3);
});

test('an unknown day keeps the lights-out streak and the quest-row streak', () => {
  assert.equal(priorLightsOutStreak(['2026-11-20', '2026-11-21', '2026-11-22', '2026-11-23', '2026-11-24'], '2026-11-26'), 5);
  assert.equal(priorLightsOutStreak(['2026-11-24'], '2026-11-26', ['2026-11-25']), 0);
  assert.equal(fireFromDays(['2026-11-24', '2026-11-26'], '2026-11-27'), 1);
  assert.equal(fireFromDays(['2026-11-24', '2026-11-26'], '2026-11-27', ['2026-11-25']), 2);
  assert.equal(questRowStreak('daily', ['2026-11-12'], '2026-11-14'), 0);
  assert.equal(questRowStreak('daily', ['2026-11-12'], '2026-11-14', ['2026-11-13']), 1);
  const before = coverageFromDays(['hit', 'hit', 'hit', 'hit']);
  const after = coverageFromDays(['hit', 'hit', 'hit', 'hit', 'unknown', 'unknown', 'unknown']);
  assert.equal(after.ratio, before.ratio);
  assert.equal(nextMasteryRun(4, 'unknown'), 4);
  assert.equal(longestMetWeekRun([...nights('2026-11-02', 6), ...nights('2026-11-16', 6)], '2026-11-30'), 2);
  assert.equal(longestMetWeekRun([...nights('2026-11-02', 6), ...nights('2026-11-16', 6)], '2026-11-30', nights('2026-11-09', 7)), 1);
});

test('manual add from a prompt pays once and a later auto sync pays 0', () => {
  const today = '2026-11-26';
  const prior = ['2026-11-20', '2026-11-21', '2026-11-22', '2026-11-23', '2026-11-24'].map((gameDay, index) => ({
    gameDay, requestId: `prior-${index}`, xp: 10,
  }));
  const manual = manualLightsOutFromPrompt(prior, '2026-11-26', today, 'prompt-manual');
  assert.equal(manual.ok, true);
  assert.equal(manual.already, false);
  assert.equal(manual.xpAwarded, 10);
  const again = manualLightsOutFromPrompt(manual.rows, '2026-11-26', today, 'prompt-manual');
  assert.equal(again.xpAwarded, 0);
  assert.equal(again.already, true);
  const auto = manualLightsOutFromPrompt(manual.rows, '2026-11-26', today, 'apple-sync');
  assert.equal(auto.xpAwarded, 0);
  assert.equal(auto.already, true);
  const tooOld = manualLightsOutFromPrompt([], '2026-11-23', today, 'old-night');
  assert.equal(tooOld.ok, false);
  assert.equal(tooOld.xpAwarded, 0);
  const spend = claimNoSpendDay([], today, today, 'spend-manual');
  assert.equal(spend.xpAwarded, 10);
  assert.equal(claimNoSpendDay([{ gameDay: today, requestId: 'spend-manual' }], today, today, 'spend-auto').xpAwarded, 0);
  assert.equal(claimNoSpendDay([], shiftDate(today, -1), today, 'yesterday').xpAwarded, 0);
});

test('the game day still changes at 5:00 AM Chicago', () => {
  const before = gameDayParts(new Date('2026-11-26T10:59:00Z')).date;
  const at = gameDayParts(new Date('2026-11-26T11:00:00Z')).date;
  assert.equal(before, '2026-11-25');
  assert.equal(at, '2026-11-26');
  assert.deepEqual(healthRecordWindow(at), ['2026-11-26', '2026-11-25', '2026-11-24']);
  const prompts = unknownDayPrompts({
    role: 'adventurer',
    questId: 'lights_out',
    days: healthRecordWindow(before),
    evidence: () => 'unknown',
    dismissed: [],
  });
  assert.deepEqual(prompts.map((prompt) => prompt.gameDay), healthRecordWindow(before));
  assert.equal(prompts[0].label, 'No data - add manually?');
});

test('no-data prompts are private to the owner and carry no money or nutrition numbers', () => {
  assert.equal(NO_DATA_PROMPT, 'No data - add manually?');
  assert.equal(noDataPromptVisible('adventurer'), true);
  assert.equal(noDataPromptVisible('companion'), false);
  assert.equal(noDataPromptVisible('signed-out'), false);
  assert.deepEqual(unknownDayPrompts({
    role: 'companion', questId: 'lights_out', days: ['2026-11-26'], evidence: () => 'unknown', dismissed: [],
  }), []);
  const owner = renderToStaticMarkup(createElement(NoDataPrompt, {
    role: 'adventurer', day: '2026-11-26', onAdd: () => {}, onDismiss: () => {},
  }));
  assert.match(owner, /No data - add manually\?/);
  assert.match(owner, />Add</);
  assert.match(owner, />Dismiss</);
  assert.doesNotMatch(owner, /\$|kcal|protein|carb|fat|balance/i);
  const izzy = renderToStaticMarkup(createElement(NoDataPrompt, {
    role: 'companion', day: '2026-11-26', onAdd: () => {}, onDismiss: () => {},
  }));
  assert.equal(izzy, '');
  for (const file of [
    'components/couple/SundayRecapCard.tsx',
    'app/(app)/companion/CompanionHome.tsx',
    'components/companion/QuestBoard.tsx',
  ]) {
    assert.doesNotMatch(read(file), /No data - add manually|NoDataPrompt/);
  }
  assert.equal(nutritionDayEvidence(0, [null, null, null, null]), 'unknown');
  assert.equal(nutritionDayEvidence(0, [0, null, null, null]), 'hit');
  assert.equal(paymentPostedState([], '2026-11-23', '2026-11-29'), 'unknown');
  assert.equal(noSpendState([], '2026-11-26'), 'unknown');
  assert.equal(weekSpendingState([], '2026-11-23', '2026-11-29', true), 'unknown');
  assert.equal(weekSpendingState([{ date: '2026-11-26', category: 'Groceries', amount: -4 }], '2026-11-23', '2026-11-29', false), 'waiting');
});

test('the forward migration does not rewrite stored XP and classifies missing finance rows as unknown', () => {
  const sql = read('supabase/migrations/202611290010_unknown_days_neutral.sql');
  assert.match(sql, /credited = false/);
  assert.match(sql, /'unknown'/);
  assert.match(sql, /record_no_spend_manual/);
  assert.match(sql, /state = 'completed'/);
  assert.doesNotMatch(sql, /expired_unfinished/);
  assert.doesNotMatch(sql, /\b(delete from|truncate|drop table|update public\.health_lights_out|update public\.xp_ledger)\b/i);
  assert.match(sql, /quest_streak_fire is intentionally unchanged/);
  const down = read('supabase/rollbacks/202611290010_unknown_days_neutral_down.sql');
  assert.match(down, /drop function if exists public\.record_no_spend_manual/);
  assert.doesNotMatch(down, /delete from public\.xp_ledger|delete from public\.health_lights_out/i);
});
