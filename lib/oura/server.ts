import type { SupabaseClient } from '@supabase/supabase-js';
import {
  OURA_AUTHORIZE_URL, OURA_TOKEN_URL, ouraOAuthUrl,
  OuraError, addDays, ouraGameDay, fetchCollection, requestTokens, runOuraSync, syntheticOuraResponses,
  type OuraTokens, type SyncOutcome,
} from './sleep';
import { decryptToken, encryptToken, parseTokenKey } from './tokenCrypto';
import { syntheticActivityResponses } from './activity';
import { ingestActivityDays } from '../activity/ingest';

const TEST_HOST = 'njqwwimzrsunheehnnnt.supabase.co';

export type OuraEnv = {
  key: Buffer | null;
  clientId: string | null;
  clientSecret: string | null;
  redirectUri: string | null;
  authorizeUrl: string;
  tokenUrl: string;
  /** undefined = the other known endpoint; null = no fallback. */
  tokenFallbackUrl: string | null | undefined;
  fixture: boolean;
};

/**
 * OURA_TEST_FIXTURE=1 swaps Oura for synthetic data. It only works off Production and only
 * against the TEST Supabase project, so it can never fake sleep on real accounts.
 */
export function readOuraEnv(env: Record<string, string | undefined> = process.env): OuraEnv {
  let testProject = false;
  try { testProject = new URL(env.NEXT_PUBLIC_SUPABASE_URL ?? '').hostname === TEST_HOST; } catch { testProject = false; }
  const fixture = env.OURA_TEST_FIXTURE === '1' && env.VERCEL_ENV !== 'production' && testProject;
  return {
    key: parseTokenKey(env.OURA_TOKEN_ENCRYPTION_KEY),
    clientId: env.OURA_CLIENT_ID?.trim() || null,
    clientSecret: env.OURA_CLIENT_SECRET?.trim() || null,
    redirectUri: env.OURA_REDIRECT_URI?.trim() || null,
    authorizeUrl: ouraOAuthUrl(env.OURA_AUTHORIZE_URL, OURA_AUTHORIZE_URL),
    tokenUrl: ouraOAuthUrl(env.OURA_TOKEN_URL, OURA_TOKEN_URL),
    // Unset: the other known Oura token endpoint. "off": no fallback. Invalid: treated as unset.
    tokenFallbackUrl: !env.OURA_TOKEN_FALLBACK_URL?.trim() ? undefined
      : env.OURA_TOKEN_FALLBACK_URL.trim().toLowerCase() === 'off' ? null
      : ouraOAuthUrl(env.OURA_TOKEN_FALLBACK_URL, '') || undefined,
    fixture,
  };
}

export function ouraConfigured(env: OuraEnv): boolean {
  return Boolean(env.key && (env.fixture || (env.clientId && env.clientSecret)));
}

export async function saveOuraTokens(db: SupabaseClient, env: OuraEnv, ownerId: string, tokens: OuraTokens, fixture = false) {
  if (!env.key) throw new OuraError('not_configured');
  const { error } = await db.rpc('oura_save_connection', {
    p_access: encryptToken(env.key, ownerId, tokens.access),
    p_refresh: tokens.refresh ? encryptToken(env.key, ownerId, tokens.refresh) : null,
    p_expires_at: tokens.expiresAt.toISOString(),
    p_fixture: fixture,
  });
  if (error) throw new OuraError('import_failed');
}

export async function syncOuraForUser(db: SupabaseClient, env: OuraEnv, ownerId: string): Promise<SyncOutcome> {
  const record = async (error: string | null, nights: number) => {
    await db.rpc('record_connector_sync', { p_connector: 'oura', p_error: error, p_nights: nights });
  };
  if (!env.key) { await record('not_configured', 0).catch(() => undefined); return { status: 'error', error: 'not_configured' }; }
  const key = env.key;
  let fixtureConnection = false;
  return runOuraSync({
    now: () => new Date(),
    async loadTokens() {
      const { data, error } = await db.rpc('oura_connection');
      if (error) throw new OuraError('import_failed');
      const row = data as { access?: string; refresh?: string | null; expires_at?: string; fixture?: boolean } | null;
      if (!row?.access || !row.expires_at) return null;
      fixtureConnection = row.fixture === true;
      if (fixtureConnection && !env.fixture) throw new OuraError('sign_in_required');
      const access = decryptToken(key, ownerId, row.access);
      if (!access) throw new OuraError('sign_in_required');
      const refresh = row.refresh ? decryptToken(key, ownerId, row.refresh) : null;
      return { access, refresh, expiresAt: new Date(row.expires_at) };
    },
    async refresh(refreshToken) {
      if (fixtureConnection) return { access: 'fixture-access', refresh: 'fixture-refresh', expiresAt: new Date(Date.now() + 86400_000) };
      if (!env.clientId || !env.clientSecret) throw new OuraError('not_configured');
      return requestTokens(fetch, { grant_type: 'refresh_token', refresh_token: refreshToken, client_id: env.clientId, client_secret: env.clientSecret },
        { tokenUrl: env.tokenUrl, fallbackTokenUrl: env.tokenFallbackUrl });
    },
    saveTokens: (tokens) => saveOuraTokens(db, env, ownerId, tokens, fixtureConnection),
    async fetchSleep(access, window) {
      if (fixtureConnection) return syntheticOuraResponses(new Date());
      const [periods, daily] = await Promise.all([
        fetchCollection(fetch, access, 'sleep', window),
        fetchCollection(fetch, access, 'daily_sleep', window),
      ]);
      return { periods: periods as never[], daily: daily as never[] };
    },
    async fetchActivity(access, window) {
      if (fixtureConnection) {
        const today = ouraGameDay(new Date());
        return syntheticActivityResponses(today, addDays(today, -1));
      }
      const daily = await fetchCollection(fetch, access, 'daily_activity', window);
      // Workouts need the separate "workout" scope. Without it Oura answers 403: leave workouts unknown.
      const workouts = await fetchCollection(fetch, access, 'workout', window).catch(() => null);
      return { daily, workouts };
    },
    ingestActivity: (days) => ingestActivityDays(db, 'oura', days),
    async ingest(nights) {
      const { data, error } = await db.rpc('ingest_oura_sleep', { p_nights: nights });
      if (error) { console.error('oura ingest failed', error.code ?? 'unknown'); return { ok: false, error: 'import_failed' }; }
      return data as { ok: boolean; error?: string; stored?: number; credited?: number; xp_awarded?: number };
    },
    recordStatus: (error, nights) => record(error, nights),
  });
}

/** Rejects cross-site form posts. Same-origin fetches send a matching Origin header. */
export function sameOrigin(request: Request, origin: string): boolean {
  const sent = request.headers.get('origin');
  return !sent || sent === origin;
}
