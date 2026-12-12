import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import {
  WHOOP_AUTHORIZE_URL, WHOOP_TOKEN_URL, WHOOP_API_BASE, WHOOP_SCOPE, WHOOP_SCOPES, WhoopError, chicagoInstant, fetchCollection,
  mergeCycles, mergeWhoopNights, mergeWorkouts, requestTokens, runWhoopSync, syncWindow, syntheticWhoopData, whoopGameDay,
} from '../lib/whoop/sleep.ts';
import { decryptToken, encryptToken, parseTokenKey } from '../lib/whoop/tokenCrypto.ts';
import { encryptToken as ouraEncrypt } from '../lib/oura/tokenCrypto.ts';

const read = (path) => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
const KEY = Buffer.alloc(32, 9);
const NOW = new Date('2026-12-11T18:00:00Z');

test('official WHOOP endpoints and the four scopes', () => {
  assert.equal(WHOOP_AUTHORIZE_URL, 'https://api.prod.whoop.com/oauth/oauth2/auth');
  assert.equal(WHOOP_TOKEN_URL, 'https://api.prod.whoop.com/oauth/oauth2/token');
  assert.equal(WHOOP_API_BASE, 'https://api.prod.whoop.com/developer/v2');
  assert.deepEqual([...WHOOP_SCOPES].sort(), ['offline', 'read:cycles', 'read:sleep', 'read:workout']);
  assert.equal(WHOOP_SCOPE, 'offline read:sleep read:workout read:cycles');
});

test('game day flips at 5 AM Chicago and the sync window starts at Chicago midnight', () => {
  assert.equal(whoopGameDay(new Date('2026-12-11T10:59:00Z')), '2026-12-10');
  assert.equal(whoopGameDay(new Date('2026-12-11T11:00:00Z')), '2026-12-11');
  assert.deepEqual(syncWindow(NOW), { start: '2026-12-07T06:00:00.000Z', end: null });
});

const sleepRow = (over = {}) => ({
  id: '11111111-1111-4111-8111-111111111111', nap: false, score_state: 'SCORED',
  start: '2026-12-10T22:20:00-06:00', end: '2026-12-11T06:30:00-06:00',
  score: { stage_summary: { total_light_sleep_time_milli: 15120000, total_slow_wave_sleep_time_milli: 6120000, total_rem_sleep_time_milli: 6480000, total_awake_time_milli: 1800000 }, sleep_performance_percentage: 91.4 },
  ...over,
});

test('mergeWhoopNights skips naps, unscored and bad rows; sleep time = light + deep + REM', () => {
  const nights = mergeWhoopNights([
    sleepRow(),
    sleepRow({ id: 'nap', nap: true }),
    sleepRow({ id: 'nap-missing', nap: undefined }),
    sleepRow({ id: 'pending', score_state: 'PENDING_SCORE' }),
    sleepRow({ id: 'unscorable', score_state: 'UNSCORABLE' }),
    sleepRow({ id: 'bad', start: 'nope' }),
    sleepRow({ id: 'backwards', start: '2026-12-11T06:30:00-06:00', end: '2026-12-10T22:20:00-06:00' }),
    sleepRow({ id: 'huge', end: '2026-12-12T22:20:00-06:00' }),
    null,
  ]);
  assert.equal(nights.length, 1);
  assert.equal(nights[0].bedtime_start, '2026-12-11T04:20:00.000Z');
  assert.equal(nights[0].total_sleep_duration, 27720);
  assert.equal(nights[0].score, 91);
  assert.equal(nights[0].type, 'long_sleep');
});

test('mergeWorkouts and mergeCycles: strain in range, steps optional (null stays null)', () => {
  const w = mergeWorkouts([
    { id: 'a', start: '2026-12-11T07:30:00-06:00', end: '2026-12-11T08:15:00-06:00', score: { strain: 9.44 } },
    { id: 'b', start: '2026-12-11T09:00:00-06:00', end: '2026-12-11T09:20:00-06:00', score_state: 'PENDING_SCORE' },
    { id: 'c', start: '2026-12-11T09:00:00-06:00', end: '2026-12-11T09:20:00-06:00', score: { strain: 99 } },
    { id: 'd', start: 'x', end: 'y' },
  ]);
  assert.deepEqual(w.map((x) => [x.id, x.strain]), [['a', 9.4], ['b', null], ['c', null]]);
  const c = mergeCycles([
    { id: 1, start: '2026-12-11T06:35:00-06:00', score_state: 'SCORED', score: { strain: 12.44 }, step_count: 9100 },
    { id: 2, start: '2026-12-10T06:35:00-06:00', score_state: 'SCORED', score: { strain: 6.1 }, step_count: null },
    { id: 3, start: '2026-12-09T06:35:00-06:00', score_state: 'PENDING_SCORE', step_count: -5 },
    { id: 4, start: 'bad' },
  ]);
  assert.deepEqual(c.map((x) => [x.id, x.strain, x.steps]), [['1', 12.4, 9100], ['2', 6.1, null], ['3', null, null]]);
});

test('synthetic fixture: last night 10:20 PM earns, 11:50 PM night is late, nap dropped, activity present', () => {
  const data = syntheticWhoopData(NOW);
  const nights = mergeWhoopNights(data.sleeps);
  assert.equal(nights.length, 2);
  assert.equal(nights[1].bedtime_start, chicagoInstant('2026-12-10', '22:20'));
  assert.equal(nights[0].bedtime_start, chicagoInstant('2026-12-09', '23:50'));
  assert.equal(mergeWorkouts(data.workouts).length, 1);
  const cycles = mergeCycles(data.cycles);
  assert.equal(cycles.at(-1).steps, 9100);
});

test('fetchCollection paginates with nextToken, sends limit/start, and maps HTTP errors without leaking the token', async () => {
  const urls = [];
  const pages = [{ records: [{ id: 1 }], next_token: 'n2' }, { records: [{ id: 2 }], next_token: null }];
  const rows = await fetchCollection(async (url, init) => {
    urls.push(url);
    assert.equal(init.headers.Authorization, 'Bearer tok');
    return { ok: true, status: 200, json: async () => pages.shift() };
  }, 'tok', 'activity/sleep', { start: '2026-12-07T06:00:00.000Z', end: null });
  assert.equal(rows.length, 2);
  assert.match(urls[0], /^https:\/\/api\.prod\.whoop\.com\/developer\/v2\/activity\/sleep\?limit=25&start=2026-12-07T06%3A00%3A00\.000Z$/);
  assert.match(urls[1], /nextToken=n2/);
  for (const [status, code] of [[401, 'sign_in_required'], [403, 'sign_in_required'], [429, 'rate_limited'], [500, 'source_failed']]) {
    await assert.rejects(fetchCollection(async () => ({ ok: false, status, json: async () => ({}) }), 'tok', 'cycle', { start: 'a', end: null }),
      (error) => error instanceof WhoopError && error.code === code && !String(error.message).includes('tok'));
  }
  await assert.rejects(fetchCollection(async () => ({ ok: true, status: 200, json: async () => ({ nope: 1 }) }), 't', 'cycle', { start: 'a', end: null }),
    (e) => e.code === 'source_failed');
});

const okTokens = (tag) => ({ ok: true, status: 200, json: async () => ({ access_token: 'A-' + tag, refresh_token: 'R-' + tag, expires_in: 3600 }) });

test('requestTokens posts form data once to the WHOOP token URL; rejections are not retried', async () => {
  const calls = [];
  const tokens = await requestTokens(async (url, init) => {
    calls.push(url);
    assert.equal(init.method, 'POST');
    assert.equal(init.headers['Content-Type'], 'application/x-www-form-urlencoded');
    assert.match(init.body, /grant_type=refresh_token/);
    assert.match(init.body, /scope=offline/);
    return okTokens('NEW');
  }, { grant_type: 'refresh_token', refresh_token: 'R1', client_id: 'id', client_secret: 's', scope: 'offline' });
  assert.equal(tokens.access, 'A-NEW');
  assert.equal(tokens.refresh, 'R-NEW');
  assert.ok(tokens.expiresAt.getTime() > Date.now());
  for (const [status, code] of [[400, 'sign_in_required'], [401, 'sign_in_required'], [429, 'rate_limited'], [500, 'source_failed']]) {
    calls.length = 0;
    await assert.rejects(requestTokens(async (url) => { calls.push(url); return { ok: false, status, json: async () => ({}) }; }, {}), (e) => e.code === code);
    assert.deepEqual(calls, [WHOOP_TOKEN_URL]);
  }
});

function deps(overrides = {}) {
  const log = { saved: [], status: [], sleep: [], activity: [] };
  const d = {
    now: () => NOW,
    loadTokens: async () => ({ access: 'A', refresh: 'R', expiresAt: new Date('2026-12-12T00:00:00Z') }),
    refresh: async () => ({ access: 'A2', refresh: 'R2', expiresAt: new Date('2026-12-13T00:00:00Z') }),
    saveTokens: async (t) => { log.saved.push(t); },
    fetchData: async () => syntheticWhoopData(NOW),
    ingestSleep: async (nights) => { log.sleep.push(nights); return { ok: true, stored: nights.length, credited: 1, xp_awarded: 5 }; },
    ingestActivity: async (w, c) => { log.activity.push([w, c]); return { ok: true, days: 2, activity_xp: 14 }; },
    recordStatus: async (error, nights) => { log.status.push([error, nights]); },
    ...overrides,
  };
  return { d, log };
}

test('runWhoopSync: ok path ingests sleep (naps gone) and activity and records success', async () => {
  const { d, log } = deps();
  const out = await runWhoopSync(d);
  assert.deepEqual(out, { status: 'ok', nights: 2, credited: 1, xpAwarded: 5, activityDays: 2, activityXp: 14 });
  assert.deepEqual(log.status, [[null, 2]]);
  assert.equal(log.saved.length, 0);
  assert.equal(log.sleep[0].length, 2);
  assert.equal(log.activity[0][0].length, 1);
});

test('runWhoopSync refreshes an expiring token and saves the new single-use pair before reading', async () => {
  const order = [];
  const { d } = deps({
    loadTokens: async () => ({ access: 'A', refresh: 'R', expiresAt: new Date('2026-12-11T18:01:00Z') }),
    saveTokens: async () => { order.push('save'); },
    fetchData: async (access) => { order.push('fetch:' + access); return { sleeps: [], workouts: [], cycles: [] }; },
  });
  await runWhoopSync(d);
  assert.deepEqual(order, ['save', 'fetch:A2']);
});

test('runWhoopSync: a 401 on a believed-valid token refreshes once and retries once', async () => {
  const seen = [];
  const { d, log } = deps({
    fetchData: async (access) => {
      seen.push(access);
      if (access === 'A') throw new WhoopError('sign_in_required');
      return { sleeps: [], workouts: [], cycles: [] };
    },
  });
  const out = await runWhoopSync(d);
  assert.equal(out.status, 'ok');
  assert.deepEqual(seen, ['A', 'A2']);
  assert.equal(log.saved.length, 1);
  // Still 401 after the refresh: error, no loop.
  const again = await runWhoopSync(deps({ fetchData: async () => { throw new WhoopError('sign_in_required'); } }).d);
  assert.deepEqual(again, { status: 'error', error: 'sign_in_required' });
});

test('runWhoopSync: a parallel sync that already spent the refresh token is recovered from the saved pair', async () => {
  let loads = 0;
  const { d } = deps({
    loadTokens: async () => (++loads === 1
      ? { access: 'OLD', refresh: 'R-spent', expiresAt: new Date('2026-12-11T18:01:00Z') }
      : { access: 'FRESH', refresh: 'R-new', expiresAt: new Date('2026-12-13T00:00:00Z') }),
    refresh: async () => { throw new WhoopError('sign_in_required'); },
    fetchData: async (access) => { assert.equal(access, 'FRESH'); return { sleeps: [], workouts: [], cycles: [] }; },
  });
  assert.equal((await runWhoopSync(d)).status, 'ok');
});

test('runWhoopSync records errors (429 stops the sync) and never reports negative XP', async () => {
  const limited = deps({ fetchData: async () => { throw new WhoopError('rate_limited'); } });
  assert.deepEqual(await runWhoopSync(limited.d), { status: 'error', error: 'rate_limited' });
  assert.deepEqual(limited.log.status, [['rate_limited', 0]]);
  assert.equal(limited.log.sleep.length, 0);
  assert.deepEqual(await runWhoopSync(deps({ ingestSleep: async () => ({ ok: false, error: 'connector_disabled' }) }).d), { status: 'error', error: 'connector_disabled' });
  assert.deepEqual(await runWhoopSync(deps({ ingestActivity: async () => ({ ok: false, error: 'invalid' }) }).d), { status: 'error', error: 'import_failed' });
  assert.deepEqual(await runWhoopSync(deps({ loadTokens: async () => ({ access: 'A', refresh: null, expiresAt: new Date(0) }) }).d), { status: 'error', error: 'sign_in_required' });
  assert.equal((await runWhoopSync(deps({ ingestSleep: async () => ({ ok: true, stored: 1, credited: 0, xp_awarded: -3 }) }).d)).xpAwarded, 0);
  assert.equal((await runWhoopSync(deps({ ingestActivity: async () => ({ ok: true, days: 1, activity_xp: -9 }) }).d)).activityXp, 0);
});

test('token crypto round-trips, is owner-bound, WHOOP-bound (not an Oura ciphertext), key must be 32 bytes', () => {
  const sealed = encryptToken(KEY, 'owner-a', 'secret-token');
  assert.match(sealed, /^v1\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/);
  assert.ok(!sealed.includes('secret-token'));
  assert.equal(decryptToken(KEY, 'owner-a', sealed), 'secret-token');
  assert.equal(decryptToken(KEY, 'owner-b', sealed), null);
  assert.equal(decryptToken(Buffer.alloc(32, 8), 'owner-a', sealed), null);
  assert.equal(decryptToken(KEY, 'owner-a', ouraEncrypt(KEY, 'owner-a', 'secret-token')), null);
  assert.equal(parseTokenKey(Buffer.alloc(16).toString('base64')), null);
  assert.ok(parseTokenKey(KEY.toString('base64')));
});

test('env: fixture is TEST-only and never Production; key falls back to the Oura key; no PKCE, no secrets in code', () => {
  const src = read('lib/whoop/server.ts');
  assert.match(src, /WHOOP_TEST_FIXTURE === '1' && env\.VERCEL_ENV !== 'production' && testProject/);
  assert.match(src, /njqwwimzrsunheehnnnt\.supabase\.co/);
  assert.match(src, /parseTokenKey\(env\.WHOOP_TOKEN_ENCRYPTION_KEY\) \?\? parseTokenKey\(env\.OURA_TOKEN_ENCRYPTION_KEY\)/);
  const connect = read('app/api/connectors/whoop/connect/route.ts');
  assert.match(connect, /scope: WHOOP_SCOPE/);
  assert.match(connect, /httpOnly: true/);
  for (const file of ['lib/whoop/sleep.ts', 'lib/whoop/server.ts', 'app/api/connectors/whoop/callback/route.ts', 'app/api/connectors/whoop/connect/route.ts']) {
    assert.doesNotMatch(read(file), /console\.(log|info|debug)\(/, file);
  }
});

test('migration: server-only tokens, owner RLS, shared one-row-per-night guard, idempotent Lights Out, activity pays nothing', () => {
  const sql = read('supabase/migrations/202612110050_whoop_sync.sql');
  assert.match(sql, /revoke all on private\.whoop_connections from public, anon, authenticated, service_role/);
  assert.match(sql, /create policy whoop_sleep_days_owner_read[\s\S]*auth\.uid\(\)\) = owner_id/);
  assert.match(sql, /create policy whoop_activity_days_owner_read[\s\S]*auth\.uid\(\)\) = owner_id/);
  assert.match(sql, /check \(source in \('apple_health', 'oura', 'whoop'\)\)/);
  assert.match(sql, /public\.record_lights_out\(v_n\.gd, v_req\)/);
  assert.match(sql, /from public\.health_sleep_ingest where owner_id = v_owner and game_day = v_n\.gd/);
  assert.match(sql, /lights_out_deadline time not null default '23:00'/);
  assert.match(sql, /connector = 'sleep'/);
  const activityFn = sql.slice(sql.indexOf('create function public.ingest_whoop_activity'), sql.indexOf('create function public.whoop_overview'));
  assert.doesNotMatch(activityFn, /record_lights_out|xp_ledger|health_lights_out/);
  assert.doesNotMatch(sql, /grant execute on function public\.ingest_whoop_[a-z]+\([a-z, ]*\) to anon/);
  const down = read('supabase/rollbacks/202612110050_whoop_sync_down.sql');
  assert.match(down, /drop table if exists private\.whoop_connections/);
  assert.doesNotMatch(sql.replace(/--.*\n/g, ''), /connector_sync_overview/);
  assert.match(read('lib/whoop/server.ts'), /ingest_activity_days', \{ p_source: 'whoop'/);
  assert.doesNotMatch(down, /(delete from|drop table[^;]*|truncate)[^;]*(health_lights_out|xp_ledger)/);
});

test('UI: WHOOP row with Connect, Sync now, activity line; Health receipt; More link', () => {
  const ui = read('components/ascension/ConnectorStatus.tsx');
  assert.match(ui, /\/api\/connectors\/whoop\/sync/);
  assert.match(ui, /\/api\/connectors\/whoop\/disconnect/);
  assert.match(ui, /Connect \{row\.label\}/);
  assert.match(ui, /data-testid="activity-whoop"/);
  assert.match(read('components/ascension/HealthPanel.tsx'), /Auto from WHOOP/);
  assert.match(read('app/(app)/more/page.tsx'), /WHOOP/);
});
