import type { SupabaseClient } from '@supabase/supabase-js';
import {
  WHOOP_API_BASE, WhoopError, fetchCollection, requestTokens, runWhoopSync, syntheticWhoopData,
  type SyncOutcome, type WhoopData, type WhoopTokens,
} from './sleep.ts';
import { decryptToken, encryptToken, parseTokenKey } from './tokenCrypto.ts';

const TEST_HOST = 'njqwwimzrsunheehnnnt.supabase.co';

export type WhoopEnv = {
  key: Buffer | null;
  clientId: string | null;
  clientSecret: string | null;
  redirectUri: string | null;
  fixture: boolean;
};

/**
 * WHOOP_TEST_FIXTURE=1 swaps WHOOP for synthetic data. It only works off Production and only
 * against the TEST Supabase project, so it can never fake sleep on real accounts.
 * The token key is WHOOP_TOKEN_ENCRYPTION_KEY, or the Oura key when that is the only one set
 * (the cipher binds "whoop:<owner>", so sharing one key between the connectors is safe).
 */
export function readWhoopEnv(env: Record<string, string | undefined> = process.env): WhoopEnv {
  let testProject = false;
  try { testProject = new URL(env.NEXT_PUBLIC_SUPABASE_URL ?? '').hostname === TEST_HOST; } catch { testProject = false; }
  return {
    key: parseTokenKey(env.WHOOP_TOKEN_ENCRYPTION_KEY) ?? parseTokenKey(env.OURA_TOKEN_ENCRYPTION_KEY),
    clientId: env.WHOOP_CLIENT_ID?.trim() || null,
    clientSecret: env.WHOOP_CLIENT_SECRET?.trim() || null,
    redirectUri: env.WHOOP_REDIRECT_URI?.trim() || null,
    fixture: env.WHOOP_TEST_FIXTURE === '1' && env.VERCEL_ENV !== 'production' && testProject,
  };
}

export function whoopConfigured(env: WhoopEnv): boolean {
  return Boolean(env.key && (env.fixture || (env.clientId && env.clientSecret)));
}

export async function saveWhoopTokens(db: SupabaseClient, env: WhoopEnv, ownerId: string, tokens: WhoopTokens, fixture = false) {
  if (!env.key) throw new WhoopError('not_configured');
  const { error } = await db.rpc('whoop_save_connection', {
    p_access: encryptToken(env.key, ownerId, tokens.access),
    p_refresh: tokens.refresh ? encryptToken(env.key, ownerId, tokens.refresh) : null,
    p_expires_at: tokens.expiresAt.toISOString(),
    p_fixture: fixture,
  });
  if (error) throw new WhoopError('import_failed');
}

export async function syncWhoopForUser(db: SupabaseClient, env: WhoopEnv, ownerId: string): Promise<SyncOutcome> {
  const record = async (error: string | null, nights: number) => {
    await db.rpc('record_connector_sync', { p_connector: 'whoop', p_error: error, p_nights: nights });
  };
  if (!env.key) { await record('not_configured', 0).catch(() => undefined); return { status: 'error', error: 'not_configured' }; }
  const key = env.key;
  let fixtureConnection = false;
  return runWhoopSync({
    now: () => new Date(),
    async loadTokens() {
      const { data, error } = await db.rpc('whoop_connection');
      if (error) throw new WhoopError('import_failed');
      const row = data as { access?: string; refresh?: string | null; expires_at?: string; fixture?: boolean } | null;
      if (!row?.access || !row.expires_at) return null;
      fixtureConnection = row.fixture === true;
      if (fixtureConnection && !env.fixture) throw new WhoopError('sign_in_required');
      const access = decryptToken(key, ownerId, row.access);
      if (!access) throw new WhoopError('sign_in_required');
      const refresh = row.refresh ? decryptToken(key, ownerId, row.refresh) : null;
      return { access, refresh, expiresAt: new Date(row.expires_at) };
    },
    async refresh(refreshToken) {
      if (fixtureConnection) return { access: 'fixture-access', refresh: 'fixture-refresh', expiresAt: new Date(Date.now() + 3600_000) };
      if (!env.clientId || !env.clientSecret) throw new WhoopError('not_configured');
      return requestTokens(fetch, { grant_type: 'refresh_token', refresh_token: refreshToken, client_id: env.clientId,
        client_secret: env.clientSecret, scope: 'offline' });
    },
    saveTokens: (tokens) => saveWhoopTokens(db, env, ownerId, tokens, fixtureConnection),
    async fetchData(access, window): Promise<WhoopData> {
      if (fixtureConnection) return syntheticWhoopData(new Date());
      // Sequential on purpose: three small requests, well under WHOOP's 100 requests/minute limit.
      const sleeps = await fetchCollection(fetch, access, 'activity/sleep', window);
      const workouts = await fetchCollection(fetch, access, 'activity/workout', window);
      const cycles = await fetchCollection(fetch, access, 'cycle', window);
      return { sleeps, workouts, cycles } as WhoopData;
    },
    async ingestSleep(nights) {
      const { data, error } = await db.rpc('ingest_whoop_sleep', { p_nights: nights });
      if (error) { console.error('whoop sleep ingest failed', error.code ?? 'unknown'); return { ok: false, error: 'import_failed' }; }
      return data as { ok: boolean; error?: string; stored?: number; credited?: number; xp_awarded?: number };
    },
    async ingestActivity(workouts, cycles) {
      const { data, error } = await db.rpc('ingest_whoop_activity', { p_workouts: workouts, p_cycles: cycles });
      if (error) { console.error('whoop activity ingest failed', error.code ?? 'unknown'); return { ok: false, error: 'import_failed' }; }
      const stored = data as { ok: boolean; error?: string; days?: number; summaries?: unknown[] };
      if (!stored?.ok) return { ok: false, error: stored?.error ?? 'import_failed' };
      // XP for steps and workouts comes from the shared activity path (one award per owner, day and kind, whichever
      // device reports first). Until that path exists in this database the data is stored and no XP is paid.
      const summaries = Array.isArray(stored.summaries) ? stored.summaries : [];
      if (summaries.length === 0) return { ok: true, days: stored.days ?? 0, activity_xp: 0 };
      const shared = await db.rpc('ingest_activity_days', { p_source: 'whoop', p_days: summaries });
      if (shared.error) {
        const missing = shared.error.code === 'PGRST202' || shared.error.code === '42883';
        if (!missing) console.error('whoop activity award failed', shared.error.code ?? 'unknown');
        return missing ? { ok: true, days: stored.days ?? 0, activity_xp: 0 } : { ok: false, error: 'import_failed' };
      }
      const award = shared.data as { ok?: boolean; error?: string; xp_awarded?: number } | null;
      if (!award?.ok) return { ok: false, error: award?.error === 'connector_disabled' ? 'connector_disabled' : 'import_failed' };
      return { ok: true, days: stored.days ?? 0, activity_xp: Math.max(0, award.xp_awarded ?? 0) };
    },
    recordStatus: (error, nights) => record(error, nights),
  });
}

/** Best-effort revoke at WHOOP when a user disconnects. Never throws; never logs the token. */
export async function revokeWhoopAccess(db: SupabaseClient, env: WhoopEnv, ownerId: string): Promise<void> {
  try {
    if (!env.key || env.fixture) return;
    const { data } = await db.rpc('whoop_connection');
    const row = data as { access?: string; fixture?: boolean } | null;
    if (!row?.access || row.fixture) return;
    const access = decryptToken(env.key, ownerId, row.access);
    if (!access) return;
    await fetch(WHOOP_API_BASE + '/user/access', { method: 'DELETE', headers: { Authorization: 'Bearer ' + access } });
  } catch { /* the local disconnect still happens */ }
}

/** Rejects cross-site form posts. Same-origin fetches send a matching Origin header. */
export function sameOrigin(request: Request, origin: string): boolean {
  const sent = request.headers.get('origin');
  return !sent || sent === origin;
}
