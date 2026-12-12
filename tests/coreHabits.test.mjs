import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import test from 'node:test';
import { HABITS, HABIT_BY_KEY, HABIT_KEYS, HABIT_SETTINGS } from '../lib/habits/config.ts';
import {
  combineManual, formatAmount, goalText, maxPeriodXp, nextRun, nextTier, slotQualifies, slotValue, slotXp, tierByHabitLevel, tierByRun, tierDef,
} from '../lib/habits/progress.ts';
import { chipLabel, habitRowView, logMessage, nextUnlockText, tierUpMessage, xpLine } from '../lib/habits/view.ts';
import { parseHabitsState } from '../lib/habits/api.ts';
import { levelFor, xpToReachLevel } from '../lib/level.ts';
import { retuneSql, seedSql } from '../scripts/habits-config-sql.mjs';

const read = (path) => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
const MIGRATION = read('supabase/migrations/202612120020_core_habits.sql');
const ROLLBACK = read('supabase/rollbacks/202612120020_core_habits_down.sql');
const H = HABIT_BY_KEY;

// ---------- config: simple to start, ramps to the full target ----------
test('seven habits, each starts small and ends at the full target', () => {
  assert.deepEqual([...HABIT_KEYS], ['exercise', 'sleep', 'reading', 'skill', 'friends', 'gratitude', 'savings']);
  assert.equal(HABITS.length, 7);
  const first = (key) => H[key].tiers[0];
  const last = (key) => H[key].tiers[H[key].tiers.length - 1];
  // tier 1 is easy
  assert.equal(first('exercise').amount, 10);
  assert.equal(first('sleep').amount, 390);
  assert.equal(first('reading').amount, 10);
  assert.equal(first('skill').goal, 1);
  assert.equal(first('friends').goal, 1);
  assert.equal(first('gratitude').amount, 1);
  assert.equal(first('savings').amount, 1);
  // the last tier is the real target from the post
  assert.equal(last('exercise').amount, 30);
  assert.ok(last('sleep').amount >= 420 && H.sleep.maxAmount === 540, 'sleep 7 to 9 hours');
  assert.equal(last('reading').amount * last('reading').goal, 300, 'about a book a week');
  assert.equal(last('friends').goal, 3);
  assert.equal(last('gratitude').amount, 3);
  assert.equal(last('savings').amount, 20);
});

test('tiers only ever get harder or equal, with unlocks that rise', () => {
  for (const habit of HABITS) {
    assert.equal(habit.tiers[0].unlockRun, 0, habit.key + ' tier 1 is open from the start');
    assert.equal(habit.tiers[0].unlockHabitLevel, 1);
    habit.tiers.forEach((tier, index) => {
      const prev = habit.tiers[index - 1];
      assert.ok(tier.eventXp >= 0 && tier.bonusXp >= 0, habit.key + ' no negative XP');
      assert.ok(Number.isInteger(tier.amount) && tier.amount >= 1 && tier.goal >= 1);
      if (!prev) return;
      assert.ok(tier.amount >= prev.amount, habit.key + ' amount');
      assert.ok(tier.goal >= prev.goal, habit.key + ' goal');
      assert.ok(tier.amount > prev.amount || tier.goal > prev.goal, habit.key + ' each tier is a real step up');
      assert.ok(tier.unlockRun > prev.unlockRun, habit.key + ' run unlock rises');
      assert.ok(tier.unlockHabitLevel > prev.unlockHabitLevel, habit.key + ' level unlock rises');
      assert.ok(tier.bonusXp + tier.eventXp * tier.goal >= prev.bonusXp + prev.eventXp * prev.goal, habit.key + ' pays at least as much');
    });
    assert.ok(habit.maxLog >= habit.tiers[habit.tiers.length - 1].amount, habit.key + ' a log can reach the top tier');
  }
});

test('XP stays small next to existing quests (Lights Out pays up to 10 a night, quests 10)', () => {
  for (const habit of HABITS) {
    habit.tiers.forEach((tier, index) => assert.ok(maxPeriodXp(habit, index + 1) <= 40, habit.key + ' tier ' + (index + 1)));
  }
});

// ---------- progression rules (mirror of core_habit_apply in SQL) ----------
test('tier by run uses the all-time best run, mirrored on the Health stage weeks 2 / 4 / 8', () => {
  const reading = H.reading;
  assert.equal(tierByRun(reading, 0), 1);
  assert.equal(tierByRun(reading, 1), 1);
  assert.equal(tierByRun(reading, 2), 2);
  assert.equal(tierByRun(reading, 4), 3);
  assert.equal(tierByRun(reading, 8), 4);
  assert.equal(tierByRun(reading, 50), 4, 'capped at the last tier');
  assert.equal(tierByRun(H.savings, 1), 2, 'savings is monthly: one month steps up');
  assert.equal(tierByRun(H.savings, 6), 5);
});

test('tier by habit level uses the character level curve on the habit own XP', () => {
  const reading = H.reading;
  assert.equal(tierByHabitLevel(reading, 0), 1);
  assert.equal(tierByHabitLevel(reading, xpToReachLevel(3) - 1), 1);
  assert.equal(tierByHabitLevel(reading, xpToReachLevel(3)), 2);
  assert.equal(tierByHabitLevel(reading, xpToReachLevel(5)), 3);
  assert.equal(tierByHabitLevel(reading, xpToReachLevel(8)), 4);
  assert.equal(levelFor(xpToReachLevel(8)).level, 8);
});

test('a tier never goes down, and either path can lift it', () => {
  const reading = H.reading;
  assert.equal(nextTier(reading, 3, 0, 0), 3, 'a missed period never lowers the tier');
  assert.equal(nextTier(reading, 1, 4, 0), 3, 'run path');
  assert.equal(nextTier(reading, 1, 0, xpToReachLevel(5)), 3, 'level path');
  assert.equal(nextTier(reading, 2, 2, 0), 2);
});

test('slots qualify at the tier amount, sleep has a 9 hour ceiling, values never add across manual and auto', () => {
  assert.equal(slotQualifies(H.reading, 1, 9), false);
  assert.equal(slotQualifies(H.reading, 1, 10), true);
  assert.equal(slotQualifies(H.reading, 2, 10), false, 'tier 2 needs 20 pages');
  assert.equal(slotQualifies(H.sleep, 1, 389), false);
  assert.equal(slotQualifies(H.sleep, 1, 390), true);
  assert.equal(slotQualifies(H.sleep, 1, 541), false, 'over 9 hours is outside 7 to 9');
  assert.equal(slotQualifies(H.sleep, 2, 400), false, 'tier 2 is 7 hours');
  assert.equal(slotQualifies(H.savings, 1, 1), true);
  assert.equal(slotQualifies(H.savings, 2, 1), false);
  assert.equal(combineManual(H.reading, 4, 6), 10, 'pages add up');
  assert.equal(combineManual(H.sleep, 400, 380), 400, 'sleep keeps the best');
  assert.equal(slotValue(10, 20), 20, 'manual 10 plus device 20 is 20, not 30');
});

test('slot XP: event XP for the first goal slots, bonus on the slot that meets the period', () => {
  assert.deepEqual(slotXp(H.reading, 1, 0), { event: 2, bonus: 0 });
  assert.deepEqual(slotXp(H.reading, 1, 1), { event: 2, bonus: 0 });
  assert.deepEqual(slotXp(H.reading, 1, 2), { event: 2, bonus: 4 });
  assert.deepEqual(slotXp(H.reading, 1, 3), { event: 0, bonus: 0 }, 'a 4th day at tier 1 pays nothing more');
  assert.deepEqual(slotXp(H.friends, 1, 0), { event: 4, bonus: 3 });
  assert.equal(maxPeriodXp(H.reading, 1), 10);
});

test('runs continue only from the previous period', () => {
  assert.equal(nextRun(0, false), 1);
  assert.equal(nextRun(1, true), 2);
  assert.equal(nextRun(5, false), 1);
});

test('a simulated climb: start at tier 1, two weeks in a row tiers up, a gap keeps the tier', () => {
  const reading = H.reading;
  let tier = 1; let run = 0; let best = 0; let xp = 0; let prevMet = false;
  const weeks = [true, true, false, true];
  const tiers = [];
  for (const met of weeks) {
    if (met) {
      run = nextRun(run, prevMet); best = Math.max(best, run);
      const def = tierDef(reading, tier);
      xp += def.goal * def.eventXp + def.bonusXp;
    } else run = 0;
    prevMet = met;
    tier = nextTier(reading, tier, best, xp);
    tiers.push(tier);
  }
  assert.deepEqual(tiers, [1, 2, 2, 2]);
  assert.equal(xp, 10 + 10 + 14, 'weeks 1 and 2 pay at tier 1, the week after the gap pays at tier 2');
});

// ---------- overlap rules ----------
test('overlap: Exercise pays only its weekly bonus because Move 20, golf and devices already pay for the movement', () => {
  for (const tier of H.exercise.tiers) assert.equal(tier.eventXp, 0);
  assert.ok(H.exercise.tiers.every((tier) => tier.bonusXp > 0));
  assert.equal(HABIT_SETTINGS.move20Minutes, 20);
  assert.ok(MIGRATION.includes("'move_20'") && MIGRATION.includes('public.golf_rounds') && MIGRATION.includes('public.activity_days'), 'evidence hooks');
});

test('overlap: one XP writer, no Lights Out, Treasury, golf or journal writes', () => {
  const inserts = MIGRATION.match(/insert into public\.xp_ledger/g) ?? [];
  assert.equal(inserts.length, 1, 'only core_habit_apply writes XP');
  for (const forbidden of ['record_lights_out', 'health_lights_out', 'finance_treasury_record_result', 'insert into public.golf_rounds', 'journal_entries', 'ingest_activity_days']) {
    assert.ok(!MIGRATION.includes(forbidden), 'does not touch ' + forbidden);
  }
  assert.ok(!/update public\.(quests|xp_ledger|quest_instances)/.test(MIGRATION), 'no edits to existing quest rows');
});

test('overlap: habit titles never repeat an existing quest', () => {
  const existing = ['Lights Out', 'Lights Out by 11 PM', 'Move 20', 'Money move', 'Izzy moment', 'Clean day', 'Quiet Days', 'Payment Guardian',
    'Subscription Hunter', 'Golf round logged', 'Drink water', 'Complete my payday money check'];
  for (const habit of HABITS) {
    assert.ok(!existing.some((title) => title.toLowerCase() === habit.title.toLowerCase()), habit.title);
    assert.ok(!existing.some((title) => ('core habit: ' + habit.title).toLowerCase() === title.toLowerCase()));
  }
});

test('overlap: golf is not a new skill', () => {
  const evaluate = MIGRATION.slice(MIGRATION.indexOf('create function public.core_habits_evaluate'), MIGRATION.indexOf('create function public.core_habits_state'));
  assert.ok(!/'skill'/.test(evaluate), 'skill is manual or journal only');
  assert.ok(!/'friends'/.test(evaluate) && !/'gratitude'/.test(evaluate) && !/'reading'/.test(evaluate));
});

// ---------- SQL in step with the config ----------
test('migration seed equals the config (node scripts/habits-config-sql.mjs)', () => {
  const block = MIGRATION.split('-- BEGIN GENERATED core_habit_seed (node scripts/habits-config-sql.mjs)\n')[1].split('\n-- END GENERATED core_habit_seed')[0];
  assert.equal(block, seedSql());
  assert.ok(retuneSql().includes('on conflict (habit_key, tier) do update'));
});

test('migration and rollback are additive and reversible', () => {
  assert.ok(!/^\s*drop\s/im.test(MIGRATION), 'the migration drops nothing');
  assert.ok(!/\balter table (?!private\.core_habit|public\.core_habit)/i.test(MIGRATION), 'no change to existing tables');
  assert.ok(!/create or replace function public\.(lifetime|record|quest|finance|ingest)/.test(MIGRATION), 'no replacement of existing functions');
  const created = [...MIGRATION.matchAll(/create (?:table|function) ((?:public|private)\.core_habit\w*)/g)].map((m) => m[1]);
  assert.ok(created.length >= 12, 'creates ' + created.length);
  for (const name of created) assert.ok(new RegExp('drop (table|function) if exists ' + name.replace('.', '\\.') + '\\b').test(ROLLBACK), 'rollback drops ' + name);
  assert.ok(/keeps every XP row/i.test(ROLLBACK));
  const files = readdirSync(new URL('../supabase/migrations/', import.meta.url)).filter((f) => /^2026121200[2-9]\d/.test(f) || f.startsWith('202612120020'));
  assert.deepEqual(files, ['202612120020_core_habits.sql']);
});

test('security: owner only, companion refused, no direct writes, no real money, no gambling, no cat wording', () => {
  for (const fn of ['core_habits_log', 'core_habits_evaluate', 'core_habits_state']) {
    const body = MIGRATION.slice(MIGRATION.indexOf('create function public.' + fn));
    assert.ok(body.slice(0, 1200).includes('finance_caller_is_companion()'), fn + ' refuses the companion');
    assert.ok(MIGRATION.includes('revoke all on function public.' + fn), fn + ' revoked from public');
  }
  assert.ok(/revoke all on public\.core_habit_state[^;]*from public, anon, authenticated/.test(MIGRATION));
  assert.ok(!/grant (insert|update|delete)/i.test(MIGRATION));
  for (const table of ['core_habit_state', 'core_habit_periods', 'core_habit_slots', 'core_habit_logs']) {
    assert.ok(MIGRATION.includes('alter table public.' + table + ' enable row level security'));
    assert.ok(MIGRATION.includes('create policy ' + table + '_owner'));
  }
  assert.ok(MIGRATION.includes("p_source not in ('manual', 'journal')"), 'a client cannot claim an auto source');
  assert.ok(!/\bamount numeric|\bbalance\b|\bmerchant\b.*insert/i.test(MIGRATION.replace(/--.*$/gm, '').replace(/public\.finance_transactions/g, '')), 'no money columns');
  const files = [MIGRATION, ROLLBACK, read('lib/habits/config.ts'), read('lib/habits/progress.ts'), read('lib/habits/view.ts'), read('components/habits/CoreHabits.tsx'), read('app/habits.css')].join('\n');
  assert.ok(!/\b(cat|cats|kitten|pet|pets|paw|paws|treat|treats|litter|gambl\w*|bet|bets|betting|loot)\b/i.test(files), 'no banned wording');
  assert.ok(!/\brandom\s*\(/i.test(MIGRATION));
});

test('Izzy never sees Core Habits: the component renders for the adventurer role only and no companion screen imports it', () => {
  const component = read('components/habits/CoreHabits.tsx');
  assert.ok(component.includes("role.mode === 'adventurer'") && component.includes('if (!owner) return null'));
  for (const dir of ['app/(app)/companion', 'app/(app)/izzy', 'components/companion', 'components/couple']) {
    const walk = (path) => readdirSync(new URL('../' + path, import.meta.url), { withFileTypes: true }).flatMap((e) => e.isDirectory() ? walk(path + '/' + e.name) : [path + '/' + e.name]);
    for (const file of walk(dir).filter((f) => /\.(ts|tsx)$/.test(f))) assert.ok(!/CoreHabits|lib\/habits/.test(read(file)), file);
  }
  assert.ok(!/xp|level|streak/i.test(read('lib/companionAccess.ts').match(/habit/i)?.[0] ?? ''));
});

// ---------- view wording ----------
const fakeState = (key, over = {}) => ({
  habit_key: key, title: H[key].title, cadence: H[key].cadence, tier: 1, current_run: 0, best_run: 0, habit_xp: 0, habit_level: 1,
  period: null, slots: [], tiers: [], ...over,
});

test('rows show the tier 1 goal in plain words', () => {
  const today = '2026-12-12';
  const words = Object.fromEntries(HABIT_KEYS.map((key) => [key, habitRowView(fakeState(key), today).goal]));
  assert.deepEqual(words, {
    exercise: '10 min on 3 days',
    sleep: '6.5 h to 9 h on 4 nights',
    reading: '10 pages on 3 days',
    skill: 'Practice once this week',
    friends: 'See a friend once this week',
    gratitude: '1 line on 3 nights',
    savings: 'Save any amount this month',
  });
  assert.equal(goalText(H.exercise, 4), '30 min on 6 days');
  assert.equal(goalText(H.sleep, 4), '7 h to 9 h on 6 nights');
  assert.equal(goalText(H.friends, 3), 'See friends 3 times this week');
  assert.equal(goalText(H.savings, 5), 'Save 20% of income this month');
  assert.equal(formatAmount(H.sleep, 390), '6.5 h');
});

test('progress dots, today state and a pending tier-up', () => {
  const today = '2026-12-12';
  const v = habitRowView(fakeState('reading', {
    tier: 2, period: { start: '2026-12-07', tier: 1, amount: 10, goal: 3, max_amount: null, qualified_slots: 2, met: false, xp_awarded: 4 },
    slots: [{ day: '2026-12-12', value: 12, qualified: true, source: null }],
  }), today);
  assert.deepEqual(v.progress, { done: 2, goal: 3 });
  assert.equal(v.todayDone, true);
  assert.equal(v.tierUpPending, true);
  assert.equal(v.periodTier, 1);
  const sleep = habitRowView(fakeState('sleep', { slots: [{ day: '2026-12-11', value: 420, qualified: true, source: 'oura' }] }), today);
  assert.equal(sleep.todayDone, true, 'sleep shows last night');
  assert.equal(sleep.logDayOffset, -1);
  assert.deepEqual(habitRowView(fakeState('savings'), today).chips.map((c) => c.label), ['Saved something', '5%', '10%', '20%']);
});

test('messages and unlock text', () => {
  assert.match(nextUnlockText(H.reading, { tier: 1, best_run: 0, habit_level: 1 }), /Tier 2 unlocks after 2 weeks in a row \(2 to go\) or habit level 3 \(you are level 1\)/);
  assert.match(nextUnlockText(H.savings, { tier: 1, best_run: 0, habit_level: 1 }), /after 1 month in a row/);
  assert.equal(nextUnlockText(H.reading, { tier: 4, best_run: 9, habit_level: 9 }), null);
  assert.equal(xpLine(H.exercise, 1), '+6 XP when the week goal is met');
  assert.equal(xpLine(H.reading, 1), '+2 XP each day, +4 XP when the week goal is met');
  assert.equal(logMessage(H.reading, { ok: true, xp_awarded: 2, newly_qualified: true, qualified: true }), 'Counted for Reading. +2 XP.');
  assert.equal(logMessage(H.reading, { ok: true, xp_awarded: 0, qualified: false }), 'Logged. Below the week target, so it does not count yet.');
  assert.equal(logMessage(H.reading, { ok: true, already: true, xp_awarded: 0 }), 'Already logged.');
  assert.equal(tierUpMessage(H.reading, 2), 'Reading is now Tier 2: 20 pages on 4 days. It starts next week.');
  assert.equal(chipLabel(H.exercise, 10), '+10 min');
});

test('the state parser ignores unknown habits and bad shapes', () => {
  assert.equal(parseHabitsState(null), null);
  assert.equal(parseHabitsState({ today: 5 }), null);
  const parsed = parseHabitsState({ today: '2026-12-12', habits: [{ habit_key: 'golf', tier: 1 }, { habit_key: 'reading', tier: 2, slots: 'x', tiers: null }, 7] });
  assert.equal(parsed.habits.length, 1);
  assert.equal(parsed.habits[0].tier, 2);
  assert.deepEqual(parsed.habits[0].slots, []);
});
