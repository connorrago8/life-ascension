import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import {
  OURA_AUTHORIZE_URL, OURA_LEGACY_TOKEN_URL, OURA_TOKEN_URL, OURA_SCOPE, ouraOAuthUrl, OuraError, addDays, chicagoInstant, fetchCollection, mergeNights, ouraGameDay,
  requestTokens, runOuraSync, syncWindow, syntheticOuraResponses,
} from '../lib/oura/sleep.ts';
import { decryptToken, encryptToken, parseTokenKey } from '../lib/oura/tokenCrypto.ts';


const read = (path) => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
const KEY = Buffer.alloc(32, 7);

test('game day flips at 5 AM Chicago', () => {
  assert.equal(ouraGameDay(new Date('2026-12-11T10:59:00Z')), '2026-12-10'); // 4:59 AM CST
  assert.equal(ouraGameDay(new Date('2026-12-11T11:00:00Z')), '2026-12-11'); // 5:00 AM CST
  assert.equal(chicagoInstant('2026-07-01', '22:15'), '2026-07-02T03:15:00.000Z'); // CDT
  assert.equal(chicagoInstant('2026-12-01', '22:15'), '2026-12-02T04:15:00.000Z'); // CST
  assert.deepEqual(syncWindow(new Date('2026-12-11T18:00:00Z')), { start_date: '2026-12-07', end_date: '2026-12-12' });
  assert.equal(addDays('2026-12-31', 1), '2027-01-01');
});

test('mergeNights keeps real sleep, drops rest/deleted/bad rows, attaches wake-day score', () => {
  const nights = mergeNights([
    { id: 'a', day: '2026-12-11', type: 'long_sleep', bedtime_start: '2026-12-10T22:15:00-06:00', bedtime_end: '2026-12-11T06:40:00-06:00', total_sleep_duration: 28000 },
    { id: 'b', day: '2026-12-11', type: 'rest', bedtime_start: '2026-12-11T13:00:00-06:00', bedtime_end: '2026-12-11T13:30:00-06:00' },
    { id: 'c', day: '2026-12-11', type: 'deleted', bedtime_start: '2026-12-11T13:00:00-06:00', bedtime_end: '2026-12-11T13:30:00-06:00' },
    { id: 'd', type: 'long_sleep', bedtime_start: 'nope', bedtime_end: '2026-12-11T06:40:00-06:00' },
    { id: 'e', type: 'long_sleep', bedtime_start: '2026-12-11T06:40:00-06:00', bedtime_end: '2026-12-10T22:00:00-06:00' },
  ], [{ day: '2026-12-11', score: 84 }, { day: '2026-12-11x', score: 1 }]);
  assert.equal(nights.length, 1);
  assert.equal(nights[0].bedtime_start, '2026-12-11T04:15:00.000Z');
  assert.equal(nights[0].score, 84);
  assert.equal(nights[0].total_sleep_duration, 28000);
});

test('synthetic fixture: last night 10:15 PM earns, prior night 11:35 PM is late, rest dropped', () => {
  const now = new Date('2026-12-11T18:00:00Z');
  const { periods, daily } = syntheticOuraResponses(now);
  const nights = mergeNights(periods, daily);
  assert.equal(nights.length, 2);
  assert.equal(nights[1].bedtime_start, chicagoInstant('2026-12-10', '22:15'));
  assert.equal(nights[1].score, 84);
});

test('fetchCollection paginates and maps HTTP errors without leaking the token', async () => {
  const urls = [];
  const pages = [{ data: [{ id: 1 }], next_token: 'n2' }, { data: [{ id: 2 }], next_token: null }];
  const rows = await fetchCollection(async (url, init) => {
    urls.push(url);
    assert.equal(init.headers.Authorization, 'Bearer tok');
    return { ok: true, status: 200, json: async () => pages.shift() };
  }, 'tok', 'sleep', { start_date: '2026-12-07', end_date: '2026-12-12' });
  assert.equal(rows.length, 2);
  assert.match(urls[0], /^https:\/\/api\.ouraring\.com\/v2\/usercollection\/sleep\?start_date=2026-12-07&end_date=2026-12-12$/);
  assert.match(urls[1], /next_token=n2/);
  for (const [status, code] of [[401, 'sign_in_required'], [429, 'rate_limited'], [500, 'source_failed']]) {
    await assert.rejects(fetchCollection(async () => ({ ok: false, status, json: async () => ({}) }), 'tok', 'daily_sleep', { start_date: 'a', end_date: 'b' }),
      (error) => error instanceof OuraError && error.code === code && !String(error.message).includes('tok'));
  }
});

const NEW_TOKEN = 'https://moi.ouraring.com/oauth/v2/ext/oauth-token';
const LEGACY_TOKEN = 'https://api.ouraring.com/oauth/token';
const okTokens = (tag) => ({ ok: true, status: 200, json: async () => ({ access_token: 'A-' + tag, refresh_token: 'R-' + tag, expires_in: 86400 }) });
const fail = (status) => ({ ok: false, status, json: async () => ({ error: 'invalid_client' }) });

test('new-portal defaults: developer.ouraring.com authorize and the moi token endpoint', () => {
  assert.equal(OURA_AUTHORIZE_URL, 'https://developer.ouraring.com/authorize');
  assert.equal(OURA_TOKEN_URL, NEW_TOKEN);
  assert.equal(OURA_LEGACY_TOKEN_URL, LEGACY_TOKEN);
});

test('requestTokens posts form data to the new-portal endpoint and reads the single-use refresh token', async () => {
  const urls = [];
  const tokens = await requestTokens(async (url, init) => {
    urls.push(url);
    assert.equal(init.headers['Content-Type'], 'application/x-www-form-urlencoded');
    assert.match(init.body, /grant_type=refresh_token/);
    return okTokens('NEW');
  }, { grant_type: 'refresh_token', refresh_token: 'R1' });
  assert.deepEqual(urls, [NEW_TOKEN]);
  assert.equal(tokens.access, 'A-NEW');
  assert.equal(tokens.refresh, 'R-NEW');
  await assert.rejects(requestTokens(async () => fail(400), {}), (e) => e.code === 'sign_in_required');
});

test('refresh falls back to the legacy token endpoint when the new one rejects with 400 or 401', async () => {
  for (const status of [400, 401]) {
    const urls = [];
    const tokens = await requestTokens(async (url, init) => {
      urls.push(url);
      assert.match(init.body, /refresh_token=R1/);
      return url === NEW_TOKEN ? fail(status) : okTokens('LEGACY');
    }, { grant_type: 'refresh_token', refresh_token: 'R1' });
    assert.deepEqual(urls, [NEW_TOKEN, LEGACY_TOKEN]);
    assert.equal(tokens.access, 'A-LEGACY');
  }
});

test('code exchange falls back too, and a legacy primary falls back to the new endpoint', async () => {
  let urls = [];
  await requestTokens(async (url) => { urls.push(url); return url === NEW_TOKEN ? fail(401) : okTokens('L'); },
    { grant_type: 'authorization_code', code: 'C' });
  assert.deepEqual(urls, [NEW_TOKEN, LEGACY_TOKEN]);
  urls = [];
  await requestTokens(async (url) => { urls.push(url); return url === LEGACY_TOKEN ? fail(400) : okTokens('N'); },
    { grant_type: 'refresh_token', refresh_token: 'R1' }, { tokenUrl: LEGACY_TOKEN });
  assert.deepEqual(urls, [LEGACY_TOKEN, NEW_TOKEN]);
});

test('no fallback on success, on 429/5xx/network errors, or when disabled', async () => {
  let urls = [];
  await requestTokens(async (url) => { urls.push(url); return okTokens('X'); }, {});
  assert.deepEqual(urls, [NEW_TOKEN]);
  for (const status of [429, 500, 503]) {
    urls = [];
    await assert.rejects(requestTokens(async (url) => { urls.push(url); return fail(status); }, {}));
    assert.deepEqual(urls, [NEW_TOKEN], 'status ' + status);
  }
  urls = [];
  await assert.rejects(requestTokens(async (url) => { urls.push(url); throw new Error('offline'); }, {}), (e) => e.code === 'source_failed');
  assert.deepEqual(urls, [NEW_TOKEN]);
  urls = [];
  await assert.rejects(requestTokens(async (url) => { urls.push(url); return fail(400); }, {}, { fallbackTokenUrl: null }), (e) => e.code === 'sign_in_required');
  assert.deepEqual(urls, [NEW_TOKEN]);
});

test('when both endpoints reject, the first error is reported and nothing is retried further', async () => {
  const urls = [];
  await assert.rejects(requestTokens(async (url) => { urls.push(url); return fail(400); }, { grant_type: 'refresh_token', refresh_token: 'R1' }),
    (e) => e instanceof OuraError && e.code === 'sign_in_required');
  assert.deepEqual(urls, [NEW_TOKEN, LEGACY_TOKEN]);
});

test('OAuth URL env overrides accept only https ouraring.com URLs', () => {
  const dflt = 'https://developer.ouraring.com/authorize';
  assert.equal(ouraOAuthUrl(undefined, dflt), dflt);
  assert.equal(ouraOAuthUrl('  ', dflt), dflt);
  assert.equal(ouraOAuthUrl('https://cloud.ouraring.com/oauth/authorize?x=1#y', dflt), 'https://cloud.ouraring.com/oauth/authorize');
  assert.equal(ouraOAuthUrl('https://api.ouraring.com/oauth/token', dflt), 'https://api.ouraring.com/oauth/token');
  for (const bad of ['http://api.ouraring.com/oauth/token', 'https://evil.example/oauth/token', 'https://ouraring.com.evil.example/t', 'https://u:p@api.ouraring.com/t', 'not a url']) {
    assert.equal(ouraOAuthUrl(bad, dflt), dflt, bad);
  }
  const src = read('lib/oura/server.ts');
  assert.match(src, /authorizeUrl: ouraOAuthUrl\(env\.OURA_AUTHORIZE_URL, OURA_AUTHORIZE_URL\)/);
  assert.match(src, /tokenUrl: ouraOAuthUrl\(env\.OURA_TOKEN_URL, OURA_TOKEN_URL\)/);
  assert.match(src, /OURA_TOKEN_FALLBACK_URL\.trim\(\)\.toLowerCase\(\) === 'off' \? null/);
  assert.match(read('app/api/connectors/oura/connect/route.ts'), /new URL\(env\.authorizeUrl\)/);
  assert.match(read('app/api/connectors/oura/callback/route.ts'), /tokenUrl: env\.tokenUrl/);
});

function deps(overrides = {}) {
  const log = { saved: [], status: [], ingested: [] };
  const d = {
    now: () => new Date('2026-12-11T18:00:00Z'),
    loadTokens: async () => ({ access: 'A', refresh: 'R', expiresAt: new Date('2026-12-12T00:00:00Z') }),
    refresh: async () => ({ access: 'A2', refresh: 'R2', expiresAt: new Date('2026-12-13T00:00:00Z') }),
    saveTokens: async (t) => { log.saved.push(t); },
    fetchSleep: async () => syntheticOuraResponses(new Date('2026-12-11T18:00:00Z')),
    ingest: async (nights) => { log.ingested.push(nights); return { ok: true, stored: nights.length, credited: 1, xp_awarded: 5 }; },
    recordStatus: async (error, nights) => { log.status.push([error, nights]); },
    ...overrides,
  };
  return { d, log };
}

test('runOuraSync: ok path records success and returns XP', async () => {
  const { d, log } = deps();
  const out = await runOuraSync(d);
  assert.deepEqual(out, { status: 'ok', nights: 2, credited: 1, xpAwarded: 5 });
  assert.deepEqual(log.status, [[null, 2]]);
  assert.equal(log.saved.length, 0);
});

test('runOuraSync refreshes an expiring token and saves the new pair before reading', async () => {
  const order = [];
  const { d, log } = deps({
    loadTokens: async () => ({ access: 'A', refresh: 'R', expiresAt: new Date('2026-12-11T18:01:00Z') }),
    saveTokens: async () => { order.push('save'); },
    fetchSleep: async (access) => { order.push('fetch:' + access); return { periods: [], daily: [] }; },
    ingest: async () => ({ ok: true, stored: 0, credited: 0, xp_awarded: 0 }),
  });
  await runOuraSync(d);
  assert.deepEqual(order, ['save', 'fetch:A2']);
  assert.deepEqual(log.status, [[null, 0]]);
});

test('runOuraSync records errors and never reports negative XP', async () => {
  let r = await runOuraSync(deps({ fetchSleep: async () => { throw new OuraError('rate_limited'); } }).d);
  assert.deepEqual(r, { status: 'error', error: 'rate_limited' });
  r = await runOuraSync(deps({ ingest: async () => ({ ok: false, error: 'connector_disabled' }) }).d);
  assert.deepEqual(r, { status: 'error', error: 'connector_disabled' });
  r = await runOuraSync(deps({ loadTokens: async () => ({ access: 'A', refresh: null, expiresAt: new Date(0) }) }).d);
  assert.deepEqual(r, { status: 'error', error: 'sign_in_required' });
  r = await runOuraSync(deps({ ingest: async () => ({ ok: true, stored: 1, credited: 0, xp_awarded: -3 }) }).d);
  assert.equal(r.xpAwarded, 0);
});

test('token crypto round-trips, is owner-bound, and the key must be 32 bytes', () => {
  const sealed = encryptToken(KEY, 'owner-a', 'secret-token');
  assert.match(sealed, /^v1\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/);
  assert.ok(!sealed.includes('secret-token'));
  assert.equal(decryptToken(KEY, 'owner-a', sealed), 'secret-token');
  assert.equal(decryptToken(KEY, 'owner-b', sealed), null);
  assert.equal(decryptToken(Buffer.alloc(32, 8), 'owner-a', sealed), null);
  assert.equal(parseTokenKey(Buffer.alloc(16).toString('base64')), null);
  assert.ok(parseTokenKey(KEY.toString('base64')));
});

test('fixture mode is TEST-only and never on Production', async () => {
  const src = read('lib/oura/server.ts');
  assert.match(src, /OURA_TEST_FIXTURE === '1' && env\.VERCEL_ENV !== 'production' && testProject/);
  assert.match(src, /njqwwimzrsunheehnnnt\.supabase\.co/);
  assert.equal(OURA_SCOPE, 'daily');
});

test('migration: server-only tokens, owner RLS, idempotent Lights Out path, tunable thresholds', () => {
  const sql = read('supabase/migrations/202612110030_oura_sleep_sync.sql');
  assert.match(sql, /revoke all on private\.oura_connections from public, anon, authenticated, service_role/);
  assert.match(sql, /create policy oura_sleep_days_owner_read[\s\S]*auth\.uid\(\)\) = owner_id/);
  assert.match(sql, /public\.record_lights_out\(v_n\.gd, v_req\)/);
  assert.match(sql, /from public\.health_sleep_ingest where owner_id = v_owner and game_day = v_n\.gd/);
  assert.match(sql, /lights_out_deadline time not null default '23:00'/);
  assert.match(sql, /connector = 'sleep'/);
  assert.doesNotMatch(sql, /grant execute on function public\.ingest_oura_sleep\(jsonb\) to anon/);
  const down = read('supabase/rollbacks/202612110030_oura_sleep_sync_down.sql');
  assert.match(down, /drop table if exists private\.oura_connections/);
  assert.doesNotMatch(down, /(delete from|drop table[^;]*|truncate)[^;]*(health_lights_out|xp_ledger)/);
});

test('UI: sync status page, Sync now, More link, Health sleep tab', () => {
  const ui = read('components/ascension/ConnectorStatus.tsx');
  assert.match(ui, /connector_sync_overview/);
  assert.match(ui, /Sync now/);
  assert.match(ui, /\/api\/connectors\/oura\/sync/);
  assert.match(read('app/(app)/more/page.tsx'), /\/settings\/connectors/);
  assert.match(read('components/ascension/HealthPanel.tsx'), /<ConnectorStatus only="oura"/);
});
