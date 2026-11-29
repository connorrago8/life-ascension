import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import test from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { lightsOutXp } from '../lib/ascension/lightsOut.ts';
import { paydayDates } from '../lib/ascension/payday.ts';
import { shiftDate } from '../lib/ascension/dates.ts';
import { gameDayParts } from '../lib/questStreak.ts';
import {
  ALL_MEMORY_SEEDS, FINANCE_MEMORY_SEEDS, HEALTH_MEMORY_SEEDS, completionDecision, dedupeAssignments, financeSpecialist,
  healthSpecialist, isMinimalText, longestMetWeekRun, mergeMemory, planBoard, privacyViolations, purposeRows, stageFor,
  validMemoryEntry, verifiedFacts, tierToPriority,
} from '../lib/specialists/index.ts';
import { StarterQuestView } from '../lib/specialists/view.ts';
import { ALL_PURPOSE_COPY } from '../lib/specialists/purposeCopy.ts';

const nights = (start, count) => Array.from({ length: count }, (_, i) => shiftDate(start, i));
const MONDAY = '2026-11-02'; // a Monday

// ---------- Finance ----------

test('finance: one payday check on the schedule days, none the day after', () => {
  const dates = paydayDates();
  assert.equal(dates[0], '2026-12-03');
  assert.equal(dates.at(-1), '2027-05-20');
  for (const day of dates) {
    const run = financeSpecialist({ gameDay: day, checks: [] });
    const paydays = run.assignments.filter((a) => a.ruleId === 'finance.payday_check.v1');
    assert.equal(paydays.length, 1, day);
    assert.equal(paydays[0].autoAssigned, true);
    assert.equal(paydays[0].source, 'calendar');
  }
  const before = financeSpecialist({ gameDay: '2026-12-02', checks: [] });
  assert.equal(before.assignments.length, 0);
  const next = financeSpecialist({ gameDay: '2026-12-04', checks: [{ payday: '2026-12-03', decision: 'minimum_only' }] });
  assert.equal(next.assignments.filter((a) => a.ruleId.startsWith('finance.payday')).length, 0);
  assert.equal(financeSpecialist({ gameDay: '2027-06-03', checks: [] }).assignments.filter((a) => a.ruleId === 'finance.payday_check.v1').length, 0);
});

test('finance: a missed payday gets one catch-up (replace, not pile up) with no penalty', () => {
  const run = financeSpecialist({ gameDay: '2027-01-05', checks: [] }); // Dec 3, Dec 17, Dec 31 are open
  const catchUps = run.assignments.filter((a) => a.ruleId === 'finance.payday_catch_up.v1');
  assert.equal(catchUps.length, 1);
  assert.equal(catchUps[0].gameDay, '2026-12-31');
  assert.equal(run.evaluation.action, 'catch_up');
  assert.equal(run.evaluation.suggestedSize, 'normal');
  const done = financeSpecialist({ gameDay: '2026-12-04', checks: [{ payday: '2026-12-03', decision: 'review_needed' }] });
  assert.equal(done.assignments.filter((a) => a.ruleId === 'finance.payday_catch_up.v1').length, 0);
});

test('finance: payday key is unique per specialist, rule and game day, and dedupes', () => {
  const a = financeSpecialist({ gameDay: '2026-12-03', checks: [] }).assignments;
  const again = financeSpecialist({ gameDay: '2026-12-03', checks: [] }).assignments;
  assert.equal(a[0].key, 'finance:finance.payday_check.v1:2026-12-03');
  assert.deepEqual(dedupeAssignments(a.map((x) => x.key), again), []);
  assert.equal(dedupeAssignments([], [...a, ...again]).length, a.length);
});

test('finance: follow-ups are optional suggestions picked by decision code, within 3 days', () => {
  const extra = financeSpecialist({ gameDay: '2026-12-04', checks: [{ payday: '2026-12-03', decision: 'extra_payment' }] });
  const s1 = extra.assignments.find((a) => a.tier === 'suggestion');
  assert.equal(s1.title, 'Pay Down a Card');
  assert.equal(s1.autoAssigned, false);
  for (const decision of ['minimum_only', 'review_needed']) {
    const run = financeSpecialist({ gameDay: '2026-12-03', checks: [{ payday: '2026-12-03', decision }] });
    assert.equal(run.assignments.find((a) => a.tier === 'suggestion').title, 'Check the Cash Buffer');
  }
  const late = financeSpecialist({ gameDay: '2026-12-07', checks: [{ payday: '2026-12-03', decision: 'extra_payment' }] });
  assert.equal(late.assignments.filter((a) => a.tier === 'suggestion').length, 0);
  const accepted = financeSpecialist({ gameDay: '2026-12-04', checks: [{ payday: '2026-12-03', decision: 'extra_payment' }], acceptedFollowUps: ['pay_down_card'] });
  assert.equal(accepted.assignments.filter((a) => a.tier === 'suggestion').length, 0);
});

test('finance: stage follows completed checks, never regresses, reminders ease off', () => {
  const dates = paydayDates();
  const stages = [0, 1, 2, 4, 7, 10, 12].map((n) => financeSpecialist({
    gameDay: '2027-05-21', checks: dates.slice(0, n).map((payday) => ({ payday, decision: 'minimum_only' })),
  }).evaluation);
  assert.deepEqual(stages.map((e) => e.stage), ['awareness', 'foundation', 'building', 'consistency', 'independence', 'mastery', 'maintenance']);
  assert.deepEqual(stages.map((e) => e.reminder), ['full', 'full', 'full', 'full', 'light', 'none', 'none']);
  assert.ok(stages.every((e) => e.presence === 'on_due_day'));
});

test('finance: three review-needed decisions in a row adds a labelled guess, not a fact', () => {
  const run = financeSpecialist({
    gameDay: '2027-01-02',
    checks: ['2026-12-03', '2026-12-17', '2026-12-31'].map((payday) => ({ payday, decision: 'review_needed' })),
  });
  const guess = run.memoryProposals.find((m) => m.key === 'prep_hint');
  assert.equal(guess.epistemic, 'interpretation');
  assert.equal(guess.confidence, 'low');
  const fact = run.memoryProposals.find((m) => m.key === 'payday_follow_through');
  assert.equal(fact.epistemic, 'verified');
  assert.match(fact.body, /Completed 3 of 3/);
});

// ---------- Health ----------

test('health: Lights Out is assigned every game day and keys on the 5 AM Chicago game day', () => {
  const before = gameDayParts(new Date('2026-12-02T10:59:00Z')).date; // 4:59 AM CST
  const at = gameDayParts(new Date('2026-12-02T11:00:00Z')).date; // 5:00 AM CST
  assert.equal(before, '2026-12-01');
  assert.equal(at, '2026-12-02');
  const a = healthSpecialist({ gameDay: before, recordedNights: [] }).assignments[0];
  const b = healthSpecialist({ gameDay: at, recordedNights: [] }).assignments[0];
  assert.equal(a.key, 'health:health.lights_out.v1:2026-12-01');
  assert.equal(b.key, 'health:health.lights_out.v1:2026-12-02');
  assert.equal(a.title, 'Lights Out by 11 PM');
  assert.equal(a.autoAssigned, true);
  assert.equal(a.tier, 'required');
});

test('health: stages from nights and finished goal weeks; the stage never regresses after a miss', () => {
  assert.equal(stageFor(0, 0), 'awareness');
  assert.equal(stageFor(3, 0), 'foundation');
  assert.equal(stageFor(8, 0), 'building');
  assert.equal(stageFor(20, 2), 'consistency');
  assert.equal(stageFor(40, 4), 'independence');
  assert.equal(stageFor(60, 8), 'mastery');
  assert.equal(stageFor(90, 12), 'maintenance');
  // Two good weeks (6 of 7). Three following nights with no sync are unknown: still Consistency, and the step does not shrink.
  const good = [...nights(MONDAY, 6), ...nights(shiftDate(MONDAY, 7), 6)];
  assert.equal(longestMetWeekRun(good, '2026-11-16'), 2);
  const quiet = healthSpecialist({ gameDay: '2026-11-19', recordedNights: good });
  assert.equal(quiet.evaluation.stage, 'consistency');
  assert.equal(quiet.evaluation.action, 'keep');
  assert.equal(quiet.evaluation.suggestedSize, 'normal');
  assert.equal(quiet.assignments[0].purpose.whyCode, 'building_habit');
  assert.equal(quiet.memoryProposals.find((m) => m.key === 'size_hint'), undefined);
  // The same three nights, observed as misses, still keep the stage and shrink the next step.
  const missed = healthSpecialist({ gameDay: '2026-11-19', recordedNights: good, missedNights: ['2026-11-16', '2026-11-17', '2026-11-18'] });
  assert.equal(missed.evaluation.stage, 'consistency');
  assert.equal(missed.evaluation.action, 'simplify');
  assert.equal(missed.evaluation.suggestedSize, 'small');
  assert.equal(missed.assignments[0].purpose.whyCode, 'recovery_small_step');
  const guess = missed.memoryProposals.find((m) => m.key === 'size_hint');
  assert.equal(guess.epistemic, 'interpretation');
});

test('health: mastery retires the daily quest to a weekly check, and a slip reactivates it', () => {
  const eightWeeks = Array.from({ length: 8 }, (_, w) => nights(shiftDate(MONDAY, w * 7), 7)).flat();
  const monday = shiftDate(MONDAY, 56);
  const mastered = healthSpecialist({ gameDay: shiftDate(monday, 8), recordedNights: eightWeeks }); // a Tuesday, a quiet week is not a setback
  assert.equal(mastered.evaluation.stage, 'mastery');
  assert.equal(mastered.evaluation.presence, 'weekly_check');
  assert.equal(mastered.evaluation.action, 'retire_from_daily');
  assert.equal(mastered.assignments.length, 0);
  const mastery = mastered.memoryProposals.find((m) => m.key === 'lights_out_mastered');
  assert.equal(mastery.epistemic, 'verified');
  const onSunday = healthSpecialist({ gameDay: shiftDate(monday, 13), recordedNights: eightWeeks });
  assert.equal(onSunday.assignments.find((a) => a.ruleId === 'health.lights_out.v1').source, 'mastery');
  // Unsynced nights after mastery are unknown. The weekly check stays.
  const quietGap = healthSpecialist({ gameDay: shiftDate(monday, 25), recordedNights: eightWeeks, memory: [mastery] });
  assert.equal(quietGap.evaluation.action, 'retire_from_daily');
  assert.equal(quietGap.evaluation.presence, 'weekly_check');
  // A slip is observed misses on the Sunday checks, with fewer than 4 known hits in the last week.
  const slipped = healthSpecialist({
    gameDay: shiftDate(monday, 25),
    recordedNights: eightWeeks,
    missedNights: nights(shiftDate(monday, 1), 24),
    memory: [mastery],
  });
  assert.equal(slipped.evaluation.action, 'reactivate');
  assert.equal(slipped.evaluation.presence, 'daily');
  assert.equal(slipped.evaluation.stage, 'building');
  assert.equal(slipped.assignments[0].ruleId, 'health.lights_out.v1');
});

test('health: Sunday follow-up is one optional suggestion, only after two good weeks, never two at once', () => {
  const good = [...nights(MONDAY, 6), ...nights(shiftDate(MONDAY, 7), 6)];
  const sunday = '2026-11-22';
  const run = healthSpecialist({ gameDay: sunday, recordedNights: good });
  const follow = run.assignments.filter((a) => a.ruleId === 'health.sunday_followup.v1');
  assert.equal(follow.length, 1);
  assert.equal(follow[0].autoAssigned, false);
  assert.equal(follow[0].tier, 'suggestion');
  assert.equal(follow[0].title, 'Pick a protein-rich meal');
  const busy = healthSpecialist({ gameDay: sunday, recordedNights: good, followUps: [{ id: 'protein_meal', status: 'in_progress' }] });
  assert.equal(busy.assignments.filter((a) => a.ruleId === 'health.sunday_followup.v1').length, 0);
  const monday = healthSpecialist({ gameDay: '2026-11-23', recordedNights: good });
  assert.equal(monday.assignments.filter((a) => a.ruleId === 'health.sunday_followup.v1').length, 0);
  const early = healthSpecialist({ gameDay: '2026-11-15', recordedNights: nights(MONDAY, 6) });
  assert.equal(early.assignments.filter((a) => a.ruleId === 'health.sunday_followup.v1').length, 0);
});

test('health: verified sleep signal adds the verified completion method; otherwise self-report or manual', () => {
  const plain = healthSpecialist({ gameDay: '2026-12-01', recordedNights: [] }).assignments[0];
  assert.deepEqual([...plain.purpose.completionMethods], ['self_reported', 'manual']);
  const sensor = healthSpecialist({ gameDay: '2026-12-01', recordedNights: [], sleepSignalConnected: true }).assignments[0];
  assert.deepEqual([...sensor.purpose.completionMethods], ['self_reported', 'verified']);
});

test('health: Lights Out XP is unchanged (5 + streak bonus capped at 5)', () => {
  assert.deepEqual([0, 1, 5, 6, 60].map(lightsOutXp), [5, 6, 10, 10, 10]);
  for (const file of readdirSync(new URL('../lib/specialists/', import.meta.url))) {
    const source = readFileSync(new URL(`../lib/specialists/${file}`, import.meta.url), 'utf8');
    assert.doesNotMatch(source, /streakXp|lightsOutXp|xp_awarded|xp_ledger/, `${file} must not touch XP`);
  }
});

// ---------- Evidence confidence ----------

test('evidence: only verified and explicit self-report auto-complete; a second source pays 0', () => {
  const allowed = ['verified', 'self_reported', 'estimated', 'uncertain'];
  const run = (evidence, explicit, alreadyCompleted = false) => completionDecision({ evidence, explicit, alreadyCompleted, allowed });
  assert.equal(run('verified', false).action, 'auto_complete');
  assert.equal(run('self_reported', true).action, 'auto_complete');
  assert.equal(run('self_reported', false).action, 'one_tap_confirm');
  assert.equal(run('estimated', true).action, 'one_tap_confirm');
  assert.equal(run('uncertain', true).action, 'one_tap_confirm');
  assert.equal(run('estimated', true).pays, false);
  const again = run('verified', true, true);
  assert.deepEqual([again.action, again.pays], ['none', false]);
  // Finance has nothing to verify: only a self-report is accepted, a "verified" claim does nothing.
  const fin = completionDecision({ evidence: 'verified', explicit: true, alreadyCompleted: false, allowed: ['self_reported'] });
  assert.equal(fin.action, 'none');
});

// ---------- Inflation guardrail ----------

test('guardrail: replace a lower-priority specialist quest before adding; never retire owner quests', () => {
  const full = Array.from({ length: 5 }, (_, i) => ({ id: `s${i}`, tier: i === 4 ? 'suggestion' : 'routine', specialistGenerated: true }));
  const replace = planBoard(full, [{ key: 'new', tier: 'required' }]);
  assert.deepEqual(replace, [{ kind: 'replace', key: 'new', retire: 's4' }]);
  const owner = [{ id: 'mine', tier: 'suggestion', specialistGenerated: false }, ...full.slice(0, 4)];
  assert.equal(planBoard(owner, [{ key: 'x', tier: 'required' }])[0].kind, 'add'); // room: only 4 specialist quests
  const allRoutine = Array.from({ length: 5 }, (_, i) => ({ id: `r${i}`, tier: 'routine', specialistGenerated: true }));
  assert.equal(planBoard(allRoutine, [{ key: 'opt', tier: 'optional' }])[0].kind, 'defer');
  assert.deepEqual(planBoard(allRoutine, [{ key: 'req', tier: 'required' }])[0], { kind: 'replace', key: 'req', retire: 'r0' });
  const allRequired = allRoutine.map((i) => ({ ...i, tier: 'required' }));
  assert.deepEqual(planBoard(allRequired, [{ key: 'req2', tier: 'required' }])[0], { kind: 'add', key: 'req2', overCapacity: true });
  assert.deepEqual(['required', 'routine', 'optional', 'suggestion'].map(tierToPriority), [1, 2, 2, 3]);
});

// ---------- Memory ----------

test('memory: seeds are valid, minimal, editable, and separate verified facts from guesses', () => {
  const keys = new Set();
  for (const seed of ALL_MEMORY_SEEDS) {
    assert.ok(validMemoryEntry(seed), seed.key);
    assert.deepEqual(privacyViolations(seed.body), [], seed.key);
    const id = `${seed.specialist}:${seed.key}`;
    assert.ok(!keys.has(id), `duplicate ${id}`);
    keys.add(id);
    if (seed.epistemic === 'interpretation') {
      assert.equal(seed.confidence, 'low');
      assert.match(seed.body, /guess|Not tested/i);
    }
  }
  assert.ok(HEALTH_MEMORY_SEEDS.some((s) => s.epistemic === 'verified') && HEALTH_MEMORY_SEEDS.some((s) => s.epistemic === 'interpretation'));
  assert.ok(FINANCE_MEMORY_SEEDS.some((s) => s.epistemic === 'interpretation'));
  assert.ok(verifiedFacts(ALL_MEMORY_SEEDS, 'finance').every((e) => e.epistemic === 'verified'));
});

test('memory: Connor-edited entries are never overwritten; specialist-owned ones refresh', () => {
  const edited = { ...HEALTH_MEMORY_SEEDS[0], body: 'My own words.', userEdited: true };
  const stored = [edited, { ...HEALTH_MEMORY_SEEDS[1] }];
  const merged = mergeMemory(stored, [
    { ...HEALTH_MEMORY_SEEDS[0], body: 'Specialist overwrite attempt.' },
    { ...HEALTH_MEMORY_SEEDS[1], body: 'Refreshed note.' },
    { key: 'Bad Key', specialist: 'health', kind: 'habit', epistemic: 'verified', confidence: 'high', body: 'x' },
  ]);
  assert.equal(merged.find((m) => m.key === HEALTH_MEMORY_SEEDS[0].key).body, 'My own words.');
  assert.equal(merged.find((m) => m.key === HEALTH_MEMORY_SEEDS[1].key).body, 'Refreshed note.');
  assert.equal(merged.length, 2);
});

// ---------- Purpose and privacy ----------

test('purpose: every generated quest shows the five purpose rows', () => {
  const runs = [
    healthSpecialist({ gameDay: '2026-12-01', recordedNights: [] }),
    financeSpecialist({ gameDay: '2026-12-03', checks: [] }),
    financeSpecialist({ gameDay: '2026-12-04', checks: [{ payday: '2026-12-03', decision: 'extra_payment' }] }),
  ];
  for (const run of runs) {
    assert.ok(run.assignments.length > 0);
    for (const a of run.assignments) {
      const rows = purposeRows(a.purpose);
      for (const field of ['assignedBy', 'supports', 'whyNow', 'progressionStage', 'completionMethod']) assert.ok(rows[field].length > 0, `${a.key} ${field}`);
    }
  }
});

test('privacy: the lint catches amounts, issuers and clinical words, and everything we emit is clean', () => {
  for (const bad of ['Pay $50 now', 'about 1200 left', 'Citi card', 'Chase payment', 'check the balance', 'patient handoff', 'Monarch import', 'rx count'])
    assert.ok(privacyViolations(bad).length > 0, bad);
  for (const text of ALL_PURPOSE_COPY) assert.ok(isMinimalText(text), text);
  const emitted = [
    ...[ '2026-12-01', '2026-12-06' ].flatMap((d) => healthSpecialist({ gameDay: d, recordedNights: nights(MONDAY, 12) }).assignments),
    ...['2026-12-03', '2026-12-04'].flatMap((d) => financeSpecialist({ gameDay: d, checks: [{ payday: '2026-12-03', decision: 'extra_payment' }] }).assignments),
  ];
  for (const a of emitted) assert.ok(isMinimalText(a.title), a.title);
  for (const run of [
    healthSpecialist({ gameDay: '2026-11-19', recordedNights: nights(MONDAY, 12) }),
    financeSpecialist({ gameDay: '2027-01-02', checks: ['2026-12-03', '2026-12-17', '2026-12-31'].map((payday) => ({ payday, decision: 'review_needed' })) }),
  ]) for (const m of run.memoryProposals) { assert.ok(validMemoryEntry(m), m.key); assert.ok(isMinimalText(m.body), m.body); }
});

test('privacy: no currency figures or issuer names appear in the specialist sources', () => {
  for (const file of readdirSync(new URL('../lib/specialists/', import.meta.url))) {
    if (file === 'privacy.ts') continue;
    const source = readFileSync(new URL(`../lib/specialists/${file}`, import.meta.url), 'utf8');
    assert.doesNotMatch(source, /\$\s?\d|\b\d{1,3},\d{3}\b/, file);
    assert.doesNotMatch(source, /\b(Citi|Chase|BofA|Savor|Amex|Walmart|Monarch)\b/, file);
  }
});

// ---------- SQL parity ----------

test('sql: the starter-memory migration mirrors the TypeScript seeds exactly and stays additive', () => {
  const sql = readFileSync(new URL('../supabase/migrations/202611280210_specialist_starter_memory.sql', import.meta.url), 'utf8');
  const rows = [...sql.matchAll(/^\s+\('(\w+)', '(\w+)', '(\w+)', '(\w+)', '(\w+)', '(\w+)', '((?:[^']|'')*)'\)/gm)]
    .map((m) => ({ specialist: m[1], key: m[2], kind: m[3], epistemic: m[4], confidence: m[6], body: m[7].replace(/''/g, "'") }));
  assert.equal(rows.length, ALL_MEMORY_SEEDS.length);
  for (const seed of ALL_MEMORY_SEEDS) {
    const row = rows.find((r) => r.specialist === seed.specialist && r.key === seed.key);
    assert.ok(row, seed.key);
    assert.deepEqual([row.kind, row.epistemic, row.confidence, row.body], [seed.kind, seed.epistemic, seed.confidence, seed.body]);
  }
  assert.match(sql, /on conflict \(owner_id, specialist_id, key\) do nothing/);
  assert.match(sql, /revoke all on function public\.seed_specialist_memory\(text\) from public, anon;/);
  assert.doesNotMatch(sql, /\b(drop table|delete from|truncate|alter table)\b/i);
  assert.doesNotMatch(sql, /xp_ledger|quest_instances|finance_|health_lights/);
});

// ---------- View ----------

test('view: each quest expands to the five purpose rows, guesses are labelled, and nothing private renders', () => {
  const html = renderToStaticMarkup(createElement(StarterQuestView, { run: financeSpecialist({ gameDay: '2026-12-03', checks: [] }) }));
  for (const label of ['Assigned by', 'Supports', 'Why now', 'Progression stage', 'Completion method']) assert.match(html, new RegExp(label));
  assert.match(html, /Complete my payday money check/);
  assert.match(html, /Finance Director/);
  assert.match(html, /data-epistemic="verified"/);
  assert.match(html, /data-epistemic="interpretation"/);
  assert.match(html, />Guess</);
  assert.doesNotMatch(html, /\$\s?\d|\d{4,}/);
  const none = renderToStaticMarkup(createElement(StarterQuestView, { run: financeSpecialist({ gameDay: '2026-12-02', checks: [] }) }));
  assert.match(none, /Nothing is owed/);
  const health = renderToStaticMarkup(createElement(StarterQuestView, { run: healthSpecialist({ gameDay: '2026-12-01', recordedNights: [] }) }));
  assert.match(health, /Lights Out by 11 PM/);
  assert.match(health, /Awareness/);
});
