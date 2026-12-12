// WHOOP API v2 sleep + activity sync. Pure helpers plus a dependency-injected sync runner.
// No imports from the app so node --test can load this file directly.
// Never log tokens, Authorization headers, or raw WHOOP bodies.
//
// Official docs (checked Dec 2026): https://developer.whoop.com/api and /docs/developing/oauth
//   authorize  https://api.prod.whoop.com/oauth/oauth2/auth
//   token      https://api.prod.whoop.com/oauth/oauth2/token   (also the refresh endpoint)
//   sleep      GET /developer/v2/activity/sleep    scope read:sleep    ("nap": true rows are naps)
//   workouts   GET /developer/v2/activity/workout  scope read:workout
//   cycles     GET /developer/v2/cycle             scope read:cycles   (day strain + step_count, steps added 2026-09-23)
//   refresh tokens need the "offline" scope; every refresh invalidates the old refresh token.
//   rate limits: 100 requests/minute and 10,000/day by default; 429 when exceeded.
import { addDays, chicagoInstant, ouraGameDay } from '../oura/sleep.ts';

export { addDays, chicagoInstant };
/** Chicago calendar date of the 5 AM game day that contains the instant (same rule as Oura and Apple Health). */
export const whoopGameDay = ouraGameDay;

export const WHOOP_AUTHORIZE_URL = 'https://api.prod.whoop.com/oauth/oauth2/auth';
export const WHOOP_TOKEN_URL = 'https://api.prod.whoop.com/oauth/oauth2/token';
export const WHOOP_API_BASE = 'https://api.prod.whoop.com/developer/v2';
/** Sleep, workouts, day strain + steps, and a refresh token. No recovery, profile or body scopes. */
export const WHOOP_SCOPES = ['offline', 'read:sleep', 'read:workout', 'read:cycles'] as const;
export const WHOOP_SCOPE = WHOOP_SCOPES.join(' ');
/** Re-sync automatically when the last attempt is older than this. */
export const WHOOP_AUTO_SYNC_AFTER_MS = 3 * 60 * 60 * 1000;
/** Days of history each sync reads. Lights Out can only credit the last 3 game days. */
export const WHOOP_LOOKBACK_DAYS = 4;
const PAGE_LIMIT = 25;
const MAX_PAGES = 4;

export type WhoopSleepRecord = {
  id?: unknown; start?: unknown; end?: unknown; nap?: unknown; score_state?: unknown; score?: unknown;
};
export type WhoopWorkoutRecord = { id?: unknown; start?: unknown; end?: unknown; sport_name?: unknown; score_state?: unknown; score?: unknown };
export type WhoopCycleRecord = { id?: unknown; start?: unknown; end?: unknown; score_state?: unknown; score?: unknown; step_count?: unknown };

export type WhoopNight = {
  id: string; type: 'long_sleep'; bedtime_start: string; bedtime_end: string;
  total_sleep_duration: number | null; score: number | null;
};
export type WhoopWorkout = { id: string; start: string; end: string; strain: number | null };
export type WhoopCycle = { id: string; start: string; strain: number | null; steps: number | null };
export type WhoopTokens = { access: string; refresh: string | null; expiresAt: Date };
export type SyncError = 'not_configured' | 'sign_in_required' | 'source_failed' | 'rate_limited' | 'import_failed' | 'connector_disabled';

export class WhoopError extends Error {
  code: SyncError;
  constructor(code: SyncError) { super(code); this.code = code; }
}

function isoInstant(value: unknown): string | null {
  if (typeof value !== 'string' || value.length > 40) return null;
  const t = Date.parse(value);
  return Number.isFinite(t) ? new Date(t).toISOString() : null;
}
function idOf(value: unknown): string | null {
  if (typeof value === 'number' && Number.isInteger(value) && value >= 0) return String(value);
  return typeof value === 'string' && value && value.length <= 100 ? value : null;
}

/** Window for the collection endpoints: from Chicago midnight N days back, no end (WHOOP defaults end to now). */
export function syncWindow(now: Date): { start: string; end: string | null } {
  return { start: chicagoInstant(addDays(whoopGameDay(now), -WHOOP_LOOKBACK_DAYS), '00:00'), end: null };
}

/**
 * Keep real overnight sleep only. Naps (nap: true) and rows WHOOP has not scored yet are skipped: a
 * pending row is picked up by the next sync. Total sleep = light + slow wave + REM, in seconds.
 * The sleep "start" is the sleep onset the Lights Out cutoff is measured against.
 */
export function mergeWhoopNights(records: WhoopSleepRecord[]): WhoopNight[] {
  const out: WhoopNight[] = [];
  for (const r of records) {
    if (!r || r.nap !== false) continue; // missing or true = skip, never guess
    const id = idOf(r.id);
    if (!id || r.score_state !== 'SCORED') continue;
    const start = isoInstant(r.start);
    const end = isoInstant(r.end);
    if (!start || !end || Date.parse(end) <= Date.parse(start) || Date.parse(end) - Date.parse(start) > 20 * 3600_000) continue;
    const score = (r.score ?? null) as { stage_summary?: Record<string, unknown>; sleep_performance_percentage?: unknown } | null;
    const st = score?.stage_summary;
    const parts = ['total_light_sleep_time_milli', 'total_slow_wave_sleep_time_milli', 'total_rem_sleep_time_milli']
      .map((k) => st?.[k]);
    const dur = parts.every((p) => typeof p === 'number' && Number.isFinite(p) && p >= 0)
      ? Math.min(Math.round((parts as number[]).reduce((s, p) => s + p, 0) / 1000), 86400) : null;
    const perf = typeof score?.sleep_performance_percentage === 'number' ? Math.round(score.sleep_performance_percentage) : null;
    out.push({ id, type: 'long_sleep', bedtime_start: start, bedtime_end: end, total_sleep_duration: dur,
      score: perf !== null && perf >= 0 && perf <= 100 ? perf : null });
  }
  return out.slice(0, 60);
}

export function mergeWorkouts(records: WhoopWorkoutRecord[]): WhoopWorkout[] {
  const out: WhoopWorkout[] = [];
  for (const r of records) {
    const id = idOf(r?.id);
    const start = isoInstant(r?.start);
    const end = isoInstant(r?.end);
    if (!id || !start || !end || Date.parse(end) <= Date.parse(start) || Date.parse(end) - Date.parse(start) > 20 * 3600_000) continue;
    const strain = (r.score as { strain?: unknown } | null | undefined)?.strain;
    out.push({ id, start, end, strain: typeof strain === 'number' && strain >= 0 && strain <= 21 ? Math.round(strain * 10) / 10 : null });
  }
  return out.slice(0, 100);
}

/** Day strain (0-21) from the scored cycle and step_count (null when WHOOP has no step data). */
export function mergeCycles(records: WhoopCycleRecord[]): WhoopCycle[] {
  const out: WhoopCycle[] = [];
  for (const r of records) {
    const id = idOf(r?.id);
    const start = isoInstant(r?.start);
    if (!id || !start) continue;
    const strain = (r.score as { strain?: unknown } | null | undefined)?.strain;
    const steps = r.step_count;
    out.push({ id, start,
      strain: r.score_state === 'SCORED' && typeof strain === 'number' && strain >= 0 && strain <= 21 ? Math.round(strain * 10) / 10 : null,
      steps: typeof steps === 'number' && Number.isInteger(steps) && steps >= 0 && steps <= 200000 ? steps : null });
  }
  return out.slice(0, 30);
}

type FetchLike = (url: string, init?: { method?: string; headers?: Record<string, string>; body?: string }) =>
  Promise<{ ok: boolean; status: number; json(): Promise<unknown> }>;

function statusError(status: number): WhoopError {
  if (status === 401 || status === 403) return new WhoopError('sign_in_required');
  if (status === 429) return new WhoopError('rate_limited');
  return new WhoopError('source_failed');
}

export type WhoopPath = 'activity/sleep' | 'activity/workout' | 'cycle';

/** Reads every page (bounded) of one collection. A 429 stops the sync as rate_limited. */
export async function fetchCollection(fetchImpl: FetchLike, access: string, path: WhoopPath,
  window: { start: string; end: string | null }): Promise<unknown[]> {
  const rows: unknown[] = [];
  let next: string | null = null;
  for (let page = 0; page < MAX_PAGES; page += 1) {
    const params = new URLSearchParams({ limit: String(PAGE_LIMIT), start: window.start });
    if (window.end) params.set('end', window.end);
    if (next) params.set('nextToken', next);
    let res;
    try {
      res = await fetchImpl(WHOOP_API_BASE + '/' + path + '?' + params.toString(), {
        headers: { Authorization: 'Bearer ' + access, 'User-Agent': 'LifeAscension/1.0' },
      });
    } catch { throw new WhoopError('source_failed'); }
    if (!res.ok) throw statusError(res.status);
    const body = await res.json().catch(() => null) as { records?: unknown; next_token?: unknown } | null;
    if (!body || !Array.isArray(body.records)) throw new WhoopError('source_failed');
    rows.push(...body.records);
    next = typeof body.next_token === 'string' && body.next_token ? body.next_token : null;
    if (!next) break;
  }
  return rows;
}

type TokenAttempt = { ok: true; tokens: WhoopTokens } | { ok: false; error: WhoopError };

/**
 * Exchanges an auth code or a refresh token for new tokens (form post, client_secret_post).
 * WHOOP refresh tokens are single use: the caller must persist the returned pair before anything else.
 */
export async function requestTokens(fetchImpl: FetchLike, form: Record<string, string>): Promise<WhoopTokens> {
  const attempt = await postToken(fetchImpl, new URLSearchParams(form).toString());
  if (attempt.ok) return attempt.tokens;
  throw attempt.error;
}

async function postToken(fetchImpl: FetchLike, body: string): Promise<TokenAttempt> {
  let res;
  try {
    res = await fetchImpl(WHOOP_TOKEN_URL, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body });
  } catch { return { ok: false, error: new WhoopError('source_failed') }; }
  if (res.status === 400 || res.status === 401) return { ok: false, error: new WhoopError('sign_in_required') };
  if (!res.ok) return { ok: false, error: statusError(res.status) };
  const parsed = await res.json().catch(() => null) as { access_token?: unknown; refresh_token?: unknown; expires_in?: unknown } | null;
  if (!parsed || typeof parsed.access_token !== 'string' || !parsed.access_token) return { ok: false, error: new WhoopError('source_failed') };
  const seconds = typeof parsed.expires_in === 'number' && parsed.expires_in > 0 ? Math.min(parsed.expires_in, 90 * 86400) : 3600;
  return { ok: true, tokens: {
    access: parsed.access_token,
    refresh: typeof parsed.refresh_token === 'string' && parsed.refresh_token ? parsed.refresh_token : null,
    expiresAt: new Date(Date.now() + seconds * 1000),
  } };
}

export type WhoopData = { sleeps: WhoopSleepRecord[]; workouts: WhoopWorkoutRecord[]; cycles: WhoopCycleRecord[] };
export type IngestResult = { ok: boolean; error?: string; stored?: number; credited?: number; xp_awarded?: number };
/** activity_xp is what the shared activity award path paid (0 when it is not installed or nothing was newly earned). */
export type ActivityResult = { ok: boolean; error?: string; days?: number; activity_xp?: number };

export type SyncDeps = {
  now: () => Date;
  loadTokens: () => Promise<WhoopTokens | null>;
  refresh: (refreshToken: string) => Promise<WhoopTokens>;
  saveTokens: (tokens: WhoopTokens) => Promise<void>;
  fetchData: (access: string, window: { start: string; end: string | null }) => Promise<WhoopData>;
  ingestSleep: (nights: WhoopNight[]) => Promise<IngestResult>;
  ingestActivity: (workouts: WhoopWorkout[], cycles: WhoopCycle[]) => Promise<ActivityResult>;
  recordStatus: (error: SyncError | null, nights: number) => Promise<void>;
};

export type SyncOutcome =
  | { status: 'ok'; nights: number; credited: number; xpAwarded: number; activityDays: number; activityXp: number }
  | { status: 'error'; error: SyncError };

const fresh = (tokens: WhoopTokens, now: Date) => tokens.expiresAt.getTime() - now.getTime() >= 5 * 60_000;

/**
 * One sync: refresh if needed (persisting the new single-use pair first), read sleep, workouts and
 * cycles, ingest, record status. Idempotent by game day in SQL. Activity XP is decided by the shared award path.
 */
export async function runWhoopSync(deps: SyncDeps): Promise<SyncOutcome> {
  const fail = async (error: SyncError): Promise<SyncOutcome> => {
    await deps.recordStatus(error, 0).catch(() => undefined);
    return { status: 'error', error };
  };
  const refreshTokens = async (tokens: WhoopTokens): Promise<WhoopTokens> => {
    if (!tokens.refresh) throw new WhoopError('sign_in_required');
    try {
      const next = await deps.refresh(tokens.refresh);
      const saved = { ...next, refresh: next.refresh ?? null };
      await deps.saveTokens(saved);
      return saved;
    } catch (error) {
      // A parallel sync may have spent this single-use refresh token already: use its saved pair.
      if (error instanceof WhoopError && error.code === 'sign_in_required') {
        const latest = await deps.loadTokens();
        if (latest && latest.access !== tokens.access && fresh(latest, deps.now())) return latest;
      }
      throw error;
    }
  };
  try {
    let tokens = await deps.loadTokens();
    if (!tokens) return { status: 'error', error: 'sign_in_required' };
    if (!fresh(tokens, deps.now())) tokens = await refreshTokens(tokens);
    const window = syncWindow(deps.now());
    let data: WhoopData;
    try {
      data = await deps.fetchData(tokens.access, window);
    } catch (error) {
      // A 401 on a token we believed valid (revoked early): one refresh, one retry.
      if (!(error instanceof WhoopError) || error.code !== 'sign_in_required' || !tokens.refresh) throw error;
      tokens = await refreshTokens(tokens);
      data = await deps.fetchData(tokens.access, window);
    }
    const nights = mergeWhoopNights(data.sleeps);
    const result = await deps.ingestSleep(nights);
    if (!result.ok) return fail(result.error === 'connector_disabled' ? 'connector_disabled' : 'import_failed');
    const activity = await deps.ingestActivity(mergeWorkouts(data.workouts), mergeCycles(data.cycles));
    if (!activity.ok) return fail('import_failed');
    await deps.recordStatus(null, result.stored ?? 0);
    return { status: 'ok', nights: result.stored ?? 0, credited: result.credited ?? 0,
      xpAwarded: Math.max(0, result.xp_awarded ?? 0), activityDays: activity.days ?? 0, activityXp: Math.max(0, activity.activity_xp ?? 0) };
  } catch (error) {
    return fail(error instanceof WhoopError ? error.code : 'source_failed');
  }
}

/**
 * Synthetic WHOOP responses for TEST verification (mirrors WHOOP's documented v2 shapes).
 * Last night asleep 10:20 PM (earns Lights Out), the night before 11:50 PM (late), plus a nap that must be skipped,
 * one workout today and a cycle with day strain and steps.
 */
export function syntheticWhoopData(now: Date): WhoopData {
  const today = whoopGameDay(now);
  const at = (day: string, hhmm: string) => chicagoInstant(day, hhmm);
  const ms = (h: number) => Math.round(h * 3600_000);
  const sleep = (id: string, day: string, start: string, end: string, nap: boolean, light: number, deep: number, rem: number) => ({
    id, cycle_id: 1, user_id: 1, start: at(day, start), end: at(nap ? day : addDays(day, 1), end), timezone_offset: '-06:00', nap, score_state: 'SCORED',
    score: { stage_summary: { total_in_bed_time_milli: ms(light + deep + rem + 0.5), total_awake_time_milli: ms(0.5), total_no_data_time_milli: 0,
      total_light_sleep_time_milli: ms(light), total_slow_wave_sleep_time_milli: ms(deep), total_rem_sleep_time_milli: ms(rem) },
      sleep_performance_percentage: 88 },
  });
  const y = addDays(today, -1);
  return {
    sleeps: [
      sleep('synthetic-whoop-sleep-' + addDays(today, -2), addDays(today, -2), '23:50', '07:10', false, 3.6, 1.5, 1.6),
      sleep('synthetic-whoop-sleep-' + y, y, '22:20', '06:30', false, 4.2, 1.7, 1.8),
      sleep('synthetic-whoop-nap-' + today, today, '13:00', '13:40', true, 0.5, 0.1, 0.05),
    ],
    workouts: [{ id: 'synthetic-whoop-workout-' + today, start: at(today, '07:30'), end: at(today, '08:15'), sport_name: 'running', score_state: 'SCORED', score: { strain: 9.4 } }],
    cycles: [
      { id: 'synthetic-whoop-cycle-' + y, start: at(y, '06:40'), end: at(today, '06:35'), score_state: 'SCORED', score: { strain: 6.1 }, step_count: 5200 },
      { id: 'synthetic-whoop-cycle-' + today, start: at(today, '06:35'), score_state: 'SCORED', score: { strain: 12.4 }, step_count: 9100 },
    ],
  };
}
