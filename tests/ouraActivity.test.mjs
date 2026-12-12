import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { cleanActivityDays, ACTIVITY_SOURCES, DEFAULT_STEP_GOAL } from '../lib/activity/days.ts';
import { mergeOuraActivity, syntheticActivityResponses } from '../lib/oura/activity.ts';
import { OuraError, runOuraSync, syntheticOuraResponses } from '../lib/oura/sleep.ts';

const read = (path) => readFileSync(new URL('../' + path, import.meta.url), 'utf8');

test('cleanActivityDays keeps good rows, rounds, bounds and drops junk', () => {
  const rows = cleanActivityDays([
    { day: '2026-12-11', steps: 9420.4, active_calories: 410, activity_score: 78, active_minutes: 35, workout_count: 1, workout_minutes: 30 },
    { day: '2026-12-10', steps: -5, activity_score: 400 },
    { day: '2026-12-09' },
    { day: 'bad', steps: 100 },
    null,
  ]);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].steps, 9420);
  assert.deepEqual(cleanActivityDays('nope'), []);
  assert.equal(cleanActivityDays(Array.from({ length: 60 }, (_, i) => ({ day: '2026-11-' + String((i % 28) + 1).padStart(2, '0'), steps: i }))).length <= 31, true);
  assert.deepEqual([...ACTIVITY_SOURCES], ['oura', 'whoop', 'apple_health']);
  assert.equal(DEFAULT_STEP_GOAL, 8000);
});

test('mergeOuraActivity maps daily_activity and sums workouts; null workouts stay unknown', () => {
  const daily = [{ day: '2026-12-11', steps: 9000, active_calories: 300, score: 80, medium_activity_time: 1200, high_activity_time: 900 }];
  const workouts = [
    { day: '2026-12-11', start_datetime: '2026-12-11T12:00:00-06:00', end_datetime: '2026-12-11T12:30:00-06:00' },
    { day: '2026-12-11', start_datetime: 'nope', end_datetime: '2026-12-11T12:30:00-06:00' },
    { day: '2026-12-11', start_datetime: '2026-12-09T12:00:00-06:00', end_datetime: '2026-12-11T12:30:00-06:00' },
  ];
  const [withW] = mergeOuraActivity(daily, workouts);
  assert.equal(withW.steps, 9000);
  assert.equal(withW.activity_score, 80);
  assert.equal(withW.active_minutes, 35);
  assert.equal(withW.workout_count, 1);
  assert.equal(withW.workout_minutes, 30);
  const [noW] = mergeOuraActivity(daily, null);
  assert.equal(noW.workout_count, null);
  assert.equal(noW.workout_minutes, null);
  assert.deepEqual(mergeOuraActivity([], []), []);
});

test('synthetic activity fixture covers a step day and a workout day', () => {
  const { daily, workouts } = syntheticActivityResponses('2026-12-11', '2026-12-10');
  const rows = mergeOuraActivity(daily, workouts);
  const today = rows.find((r) => r.day === '2026-12-11');
  const yesterday = rows.find((r) => r.day === '2026-12-10');
  assert.ok(today.steps >= 8000 && today.active_minutes >= 30);
  assert.ok(yesterday.steps < 8000 && yesterday.workout_minutes >= 20);
});

function deps(overrides = {}) {
  const log = { activity: [], status: [] };
  const d = {
    now: () => new Date('2026-12-11T18:00:00Z'),
    loadTokens: async () => ({ access: 'A', refresh: 'R', expiresAt: new Date('2026-12-12T00:00:00Z') }),
    refresh: async () => { throw new Error('no refresh'); },
    saveTokens: async () => undefined,
    fetchSleep: async () => syntheticOuraResponses(new Date('2026-12-11T18:00:00Z')),
    ingest: async (nights) => ({ ok: true, stored: nights.length, credited: 1, xp_awarded: 5 }),
    fetchActivity: async () => syntheticActivityResponses('2026-12-11', '2026-12-10'),
    ingestActivity: async (days) => { log.activity.push(days); return { ok: true, stored: days.length, credited: 3, xp_awarded: 22 }; },
    recordStatus: async (error, nights) => { log.status.push([error, nights]); },
    ...overrides,
  };
  return { d, log };
}

test('runOuraSync reports activity XP next to sleep XP', async () => {
  const { d, log } = deps();
  const out = await runOuraSync(d);
  assert.equal(out.status, 'ok');
  assert.equal(out.xpAwarded, 5);
  assert.deepEqual(out.activity, { status: 'ok', days: 2, credited: 3, xpAwarded: 22, workouts: 'ok' });
  assert.equal(log.activity.length, 1);
});

test('an activity failure never fails the sleep sync, and a missing workout scope is non-fatal', async () => {
  let out = await runOuraSync(deps({ fetchActivity: async () => { throw new OuraError('rate_limited'); } }).d);
  assert.equal(out.status, 'ok');
  assert.deepEqual(out.activity, { status: 'error', error: 'rate_limited' });
  out = await runOuraSync(deps({ ingestActivity: async () => ({ ok: false, error: 'connector_disabled' }) }).d);
  assert.deepEqual(out.activity, { status: 'error', error: 'connector_disabled' });
  out = await runOuraSync(deps({ fetchActivity: async () => ({ daily: syntheticActivityResponses('2026-12-11', '2026-12-10').daily, workouts: null }) }).d);
  assert.equal(out.activity.workouts, 'unavailable');
  out = await runOuraSync(deps({ ingestActivity: async () => ({ ok: true, stored: 1, credited: 0, xp_awarded: -9 }) }).d);
  assert.equal(out.activity.xpAwarded, 0);
  out = await runOuraSync(deps({ fetchActivity: undefined, ingestActivity: undefined }).d);
  assert.equal(out.activity, undefined);
});

test('a sleep failure skips activity entirely', async () => {
  const { d, log } = deps({ ingest: async () => ({ ok: false, error: 'connector_disabled' }) });
  const out = await runOuraSync(d);
  assert.deepEqual(out, { status: 'error', error: 'connector_disabled' });
  assert.equal(log.activity.length, 0);
});

test('migration is additive, tunable, RLS-protected and has a down file', () => {
  const up = read('supabase/migrations/202612110040_activity_sync.sql');
  const down = read('supabase/rollbacks/202612110040_activity_sync_down.sql');
  assert.doesNotMatch(up, /drop\s+(table|column)/i);
  assert.match(up, /private\.activity_config/);
  assert.match(up, /step_goal[^\n]*8000/i);
  for (const table of ['activity_days', 'activity_awards']) {
    assert.match(up, new RegExp('alter table public\\.' + table + ' enable row level security'));
  }
  assert.match(up, /revoke all on function public\.ingest_activity_days\(text, jsonb\) from public, anon/);
  assert.match(up, /private\.connector_modes/);
  assert.match(up, /quest_today\(\)/);
  assert.match(up, /activity_awards/);
  assert.match(up, /lifetime_xp_total/);
  assert.match(up, /xp_awarded integer not null check \(xp_awarded >= 1\)/);
  assert.match(down, /drop table if exists public\.activity_awards/);
  assert.match(down, /drop function if exists public\.ingest_activity_days/);
  assert.match(down, /lifetime_xp_total/);
});

test('Connected apps is reachable from Account settings and the More page', () => {
  const settings = read('components/AccountSettings.tsx');
  const apple = settings.indexOf('/settings/apple-health');
  const connected = settings.indexOf('href="/settings/connectors"');
  assert.ok(apple > 0 && connected > apple, 'Connected apps link follows Apple Health');
  assert.match(settings, /Connected apps<\/Link>/);
  assert.match(read('app/(app)/more/page.tsx'), /\/settings\/connectors/);
});
