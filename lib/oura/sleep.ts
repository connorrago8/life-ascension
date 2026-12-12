// Oura API v2 sleep sync. Pure helpers plus a dependency-injected sync runner.
// No runtime imports from the app so node --test can load this file directly (type imports are erased).
// Never log tokens, Authorization headers, or raw Oura bodies.

/**
 * Oura runs two developer portals with two OAuth stacks.
 * - New portal (developer.ouraring.com, the only one that still creates apps): authorize via the
 *   documented universal link, tokens via Oura's "moi" authorization server (undocumented, but
 *   reported by several integrations; the legacy token endpoint rejects new-portal apps with 400/401).
 * - Legacy portal (cloud.ouraring.com): https://cloud.ouraring.com/oauth/authorize and
 *   https://api.ouraring.com/oauth/token.
 * Both can be overridden with OURA_AUTHORIZE_URL / OURA_TOKEN_URL (see lib/oura/server.ts).
 */
import type { ActivityDay } from '../activity/days';
import { mergeOuraActivity } from './activity.ts';

export const OURA_AUTHORIZE_URL = 'https://developer.ouraring.com/authorize';
export const OURA_TOKEN_URL = 'https://moi.ouraring.com/oauth/v2/ext/oauth-token';
export const OURA_LEGACY_AUTHORIZE_URL = 'https://cloud.ouraring.com/oauth/authorize';
export const OURA_LEGACY_TOKEN_URL = 'https://api.ouraring.com/oauth/token';
/**
 * Optional OAuth URL overrides. Only https URLs on an ouraring.com host are accepted, so a bad
 * value can never send the client secret or a token to another site. Anything else falls back.
 */
export function ouraOAuthUrl(value: string | undefined, fallback: string): string {
  const raw = value?.trim();
  if (!raw) return fallback;
  try {
    const url = new URL(raw);
    const host = url.hostname.toLowerCase();
    if (url.protocol !== 'https:' || url.username || url.password || !(host === 'ouraring.com' || host.endsWith('.ouraring.com'))) return fallback;
    return url.origin + url.pathname;
  } catch { return fallback; }
}

export const OURA_API_BASE = 'https://api.ouraring.com';
/** Sleep periods and daily sleep scores both sit under the "daily" scope. */
export const OURA_SCOPE = 'daily';
/** Re-sync automatically when the last attempt is older than this. */
export const OURA_AUTO_SYNC_AFTER_MS = 3 * 60 * 60 * 1000;
/** Days of history each sync reads. Lights Out can only credit the last 3 game days. */
export const OURA_LOOKBACK_DAYS = 4;
const MAX_PAGES = 5;
const GAME_DAY_HOURS = 5;

export type OuraSleepPeriod = {
  id?: unknown; day?: unknown; type?: unknown; bedtime_start?: unknown; bedtime_end?: unknown;
  total_sleep_duration?: unknown;
};
export type OuraDailySleep = { day?: unknown; score?: unknown };
export type OuraNight = {
  id: string; type: string; bedtime_start: string; bedtime_end: string;
  total_sleep_duration: number | null; score: number | null;
};
export type OuraTokens = { access: string; refresh: string | null; expiresAt: Date };
export type SyncError = 'not_configured' | 'sign_in_required' | 'source_failed' | 'rate_limited' | 'import_failed' | 'connector_disabled';

export class OuraError extends Error {
  code: SyncError;
  constructor(code: SyncError) { super(code); this.code = code; }
}

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const KEEP_TYPES = new Set(['long_sleep', 'sleep', 'late_nap']);

/** Chicago calendar date of the 5 AM game day that contains the instant. */
export function ouraGameDay(now: Date): string {
  const shifted = new Date(now.getTime() - GAME_DAY_HOURS * 3600_000);
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Chicago', year: 'numeric', month: '2-digit', day: '2-digit' })
    .formatToParts(shifted);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? '';
  return get('year') + '-' + get('month') + '-' + get('day');
}

export function addDays(day: string, delta: number): string {
  const d = new Date(day + 'T12:00:00Z');
  d.setUTCDate(d.getUTCDate() + delta);
  return d.toISOString().slice(0, 10);
}

/** Oura dates are wake days; end_date is padded one day so last night is always included. */
export function syncWindow(now: Date): { start_date: string; end_date: string } {
  const today = ouraGameDay(now);
  return { start_date: addDays(today, -OURA_LOOKBACK_DAYS), end_date: addDays(today, 1) };
}

function isoInstant(value: unknown): string | null {
  if (typeof value !== 'string' || value.length > 40) return null;
  const t = Date.parse(value);
  return Number.isFinite(t) ? new Date(t).toISOString() : null;
}

/** Keep only real sleep periods, attach that wake day's sleep score, drop everything else. */
export function mergeNights(periods: OuraSleepPeriod[], daily: OuraDailySleep[]): OuraNight[] {
  const scores = new Map<string, number>();
  for (const row of daily) {
    if (typeof row?.day === 'string' && DAY.test(row.day) && Number.isInteger(row.score)
        && (row.score as number) >= 0 && (row.score as number) <= 100) scores.set(row.day, row.score as number);
  }
  const out: OuraNight[] = [];
  for (const p of periods) {
    if (!p || typeof p.id !== 'string' || !p.id || p.id.length > 100) continue;
    if (typeof p.type !== 'string' || !KEEP_TYPES.has(p.type)) continue;
    const start = isoInstant(p.bedtime_start);
    const end = isoInstant(p.bedtime_end);
    if (!start || !end || Date.parse(end) <= Date.parse(start) || Date.parse(end) - Date.parse(start) > 20 * 3600_000) continue;
    const dur = Number.isInteger(p.total_sleep_duration) && (p.total_sleep_duration as number) >= 0
      ? Math.min(p.total_sleep_duration as number, 86400) : null;
    const day = typeof p.day === 'string' && DAY.test(p.day) ? p.day : null;
    out.push({ id: p.id, type: p.type, bedtime_start: start, bedtime_end: end,
      total_sleep_duration: dur, score: day ? scores.get(day) ?? null : null });
  }
  return out.slice(0, 60);
}

type FetchLike = (url: string, init?: { method?: string; headers?: Record<string, string>; body?: string }) =>
  Promise<{ ok: boolean; status: number; json(): Promise<unknown> }>;

function statusError(status: number): OuraError {
  if (status === 401 || status === 403) return new OuraError('sign_in_required');
  if (status === 429) return new OuraError('rate_limited');
  return new OuraError('source_failed');
}

/** Reads every page (bounded) of one usercollection endpoint. */
export async function fetchCollection(fetchImpl: FetchLike, access: string, path: 'sleep' | 'daily_sleep' | 'daily_activity' | 'workout',
  window: { start_date: string; end_date: string }): Promise<unknown[]> {
  const rows: unknown[] = [];
  let next: string | null = null;
  for (let page = 0; page < MAX_PAGES; page += 1) {
    const params = new URLSearchParams({ start_date: window.start_date, end_date: window.end_date });
    if (next) params.set('next_token', next);
    let res;
    try {
      res = await fetchImpl(OURA_API_BASE + '/v2/usercollection/' + path + '?' + params.toString(), {
        headers: { Authorization: 'Bearer ' + access, 'User-Agent': 'LifeAscension/1.0' },
      });
    } catch { throw new OuraError('source_failed'); }
    if (!res.ok) throw statusError(res.status);
    const body = await res.json().catch(() => null) as { data?: unknown; next_token?: unknown } | null;
    if (!body || !Array.isArray(body.data)) throw new OuraError('source_failed');
    rows.push(...body.data);
    next = typeof body.next_token === 'string' && body.next_token ? body.next_token : null;
    if (!next) break;
  }
  return rows;
}

export type TokenEndpoints = {
  /** Tried first. Defaults to the new-portal token endpoint. */
  tokenUrl?: string;
  /** Tried once if the first endpoint rejects the request with 400/401. null disables the fallback. */
  fallbackTokenUrl?: string | null;
};

/** The other known Oura token endpoint, used as the default fallback. */
export function otherTokenUrl(tokenUrl: string): string | null {
  if (tokenUrl === OURA_TOKEN_URL) return OURA_LEGACY_TOKEN_URL;
  if (tokenUrl === OURA_LEGACY_TOKEN_URL) return OURA_TOKEN_URL;
  return null;
}

type TokenAttempt = { ok: true; tokens: OuraTokens } | { ok: false; status: number; error: OuraError };

async function postToken(fetchImpl: FetchLike, url: string, body: string): Promise<TokenAttempt> {
  let res;
  try {
    res = await fetchImpl(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body,
    });
  } catch { return { ok: false, status: 0, error: new OuraError('source_failed') }; }
  if (res.status === 400 || res.status === 401) return { ok: false, status: res.status, error: new OuraError('sign_in_required') };
  if (!res.ok) return { ok: false, status: res.status, error: statusError(res.status) };
  const parsed = await res.json().catch(() => null) as { access_token?: unknown; refresh_token?: unknown; expires_in?: unknown } | null;
  if (!parsed || typeof parsed.access_token !== 'string' || !parsed.access_token) {
    return { ok: false, status: res.status, error: new OuraError('source_failed') };
  }
  const seconds = typeof parsed.expires_in === 'number' && parsed.expires_in > 0 ? Math.min(parsed.expires_in, 90 * 86400) : 86400;
  return { ok: true, tokens: {
    access: parsed.access_token,
    refresh: typeof parsed.refresh_token === 'string' && parsed.refresh_token ? parsed.refresh_token : null,
    expiresAt: new Date(Date.now() + seconds * 1000),
  } };
}

/**
 * Exchanges an auth code or a single-use refresh token for new tokens.
 * A 400/401 means the endpoint refused the request (for example the wrong portal's endpoint), so the
 * other known endpoint is tried once. A success is never retried, so a single-use code or refresh
 * token is never spent twice. Retrying after a rejection assumes the refusal did not consume it,
 * which is what the Home Assistant Oura integration relies on for the same fallback.
 */
export async function requestTokens(fetchImpl: FetchLike, form: Record<string, string>, endpoints: TokenEndpoints = {}): Promise<OuraTokens> {
  const primary = endpoints.tokenUrl || OURA_TOKEN_URL;
  const fallback = endpoints.fallbackTokenUrl === undefined ? otherTokenUrl(primary) : endpoints.fallbackTokenUrl;
  const body = new URLSearchParams(form).toString();
  const first = await postToken(fetchImpl, primary, body);
  if (first.ok) return first.tokens;
  if (fallback && fallback !== primary && (first.status === 400 || first.status === 401)) {
    const second = await postToken(fetchImpl, fallback, body);
    if (second.ok) return second.tokens;
  }
  throw first.error;
}

export type SyncDeps = {
  now: () => Date;
  loadTokens: () => Promise<OuraTokens | null>;
  refresh: (refreshToken: string) => Promise<OuraTokens>;
  saveTokens: (tokens: OuraTokens) => Promise<void>;
  fetchSleep: (access: string, window: { start_date: string; end_date: string }) => Promise<{ periods: OuraSleepPeriod[]; daily: OuraDailySleep[] }>;
  ingest: (nights: OuraNight[]) => Promise<{ ok: boolean; error?: string; stored?: number; credited?: number; xp_awarded?: number }>;
  recordStatus: (error: SyncError | null, nights: number) => Promise<void>;
  /** Optional steps/activity step. Failures here never fail the sleep sync. */
  fetchActivity?: (access: string, window: { start_date: string; end_date: string }) => Promise<{ daily: unknown[]; workouts: unknown[] | null }>;
  ingestActivity?: (days: ActivityDay[]) => Promise<{ ok: boolean; error?: string; stored?: number; credited?: number; xp_awarded?: number }>;
};

export type ActivityOutcome =
  | { status: 'ok'; days: number; credited: number; xpAwarded: number; workouts: 'ok' | 'unavailable' }
  | { status: 'error'; error: SyncError };

export type SyncOutcome =
  | { status: 'ok'; nights: number; credited: number; xpAwarded: number; activity?: ActivityOutcome }
  | { status: 'error'; error: SyncError };

/** One sync: refresh if needed, read sleep + daily_sleep, ingest, record status. Idempotent by game day in SQL. */
export async function runOuraSync(deps: SyncDeps): Promise<SyncOutcome> {
  const fail = async (error: SyncError): Promise<SyncOutcome> => {
    await deps.recordStatus(error, 0).catch(() => undefined);
    return { status: 'error', error };
  };
  try {
    let tokens = await deps.loadTokens();
    if (!tokens) return { status: 'error', error: 'sign_in_required' };
    if (tokens.expiresAt.getTime() - deps.now().getTime() < 5 * 60_000) {
      if (!tokens.refresh) return fail('sign_in_required');
      const fresh = await deps.refresh(tokens.refresh);
      // Oura refresh tokens are single use: persist the new pair before reading data.
      tokens = { ...fresh, refresh: fresh.refresh ?? null };
      await deps.saveTokens(tokens);
    }
    const { periods, daily } = await deps.fetchSleep(tokens.access, syncWindow(deps.now()));
    const nights = mergeNights(periods, daily);
    const result = await deps.ingest(nights);
    if (!result.ok) return fail(result.error === 'connector_disabled' ? 'connector_disabled' : 'import_failed');
    const activity = await syncActivity(deps, tokens.access);
    await deps.recordStatus(null, result.stored ?? 0);
    return { status: 'ok', nights: result.stored ?? 0, credited: result.credited ?? 0, xpAwarded: Math.max(0, result.xp_awarded ?? 0), ...(activity ? { activity } : {}) };
  } catch (error) {
    return fail(error instanceof OuraError ? error.code : 'source_failed');
  }
}

/** Steps and activity after the sleep step. Best effort: a failure is reported but never fails the sync. */
async function syncActivity(deps: SyncDeps, access: string): Promise<ActivityOutcome | null> {
  if (!deps.fetchActivity || !deps.ingestActivity) return null;
  try {
    const { daily, workouts } = await deps.fetchActivity(access, syncWindow(deps.now()));
    const days = mergeOuraActivity(daily, workouts);
    const result = await deps.ingestActivity(days);
    if (!result.ok) return { status: 'error', error: result.error === 'connector_disabled' ? 'connector_disabled' : 'import_failed' };
    return { status: 'ok', days: result.stored ?? 0, credited: result.credited ?? 0, xpAwarded: Math.max(0, result.xp_awarded ?? 0),
      workouts: workouts === null ? 'unavailable' : 'ok' };
  } catch (error) {
    return { status: 'error', error: error instanceof OuraError ? error.code : 'source_failed' };
  }
}

/** Synthetic Oura responses for TEST verification. Last night 10:15 PM (earns Lights Out), the night before 11:35 PM (late). */
export function syntheticOuraResponses(now: Date): { periods: OuraSleepPeriod[]; daily: OuraDailySleep[] } {
  const today = ouraGameDay(now);
  const at = (day: string, hhmm: string) => chicagoInstant(day, hhmm);
  const night = (day: string, start: string, end: string, secs: number) => ({
    id: 'synthetic-oura-' + day, day: addDays(day, 1), type: 'long_sleep',
    bedtime_start: at(day, start), bedtime_end: at(addDays(day, 1), end), total_sleep_duration: secs,
  });
  return {
    periods: [
      night(addDays(today, -2), '23:35', '07:05', 25200),
      night(addDays(today, -1), '22:15', '06:40', 28320),
      { id: 'synthetic-oura-rest', day: today, type: 'rest', bedtime_start: at(today, '13:00'), bedtime_end: at(today, '13:30') },
    ],
    daily: [{ day: addDays(today, -1), score: 71 }, { day: today, score: 84 }],
  };
}

/** ISO instant for a Chicago wall-clock time (handles DST by probing the offset). */
export function chicagoInstant(day: string, hhmm: string): string {
  const guess = Date.parse(day + 'T' + hhmm + ':00Z');
  for (const offset of [5, 6]) {
    const candidate = new Date(guess + offset * 3600_000);
    const wall = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Chicago', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
      .format(candidate).replace(', ', 'T');
    if (wall === day + 'T' + hhmm) return candidate.toISOString();
  }
  return new Date(guess + 6 * 3600_000).toISOString();
}
