import { NextResponse, type NextRequest } from 'next/server';
import { randomBytes } from 'node:crypto';
import { WHOOP_AUTHORIZE_URL, WHOOP_SCOPE } from '../../../../../lib/whoop/sleep';
import { readWhoopEnv, saveWhoopTokens, syncWhoopForUser, whoopConfigured } from '../../../../../lib/whoop/server';
import { requestOrigin } from '../../../../../lib/requestOrigin';
import { applyPendingCookies, readSessionUser } from '../../../../../lib/supabaseServer';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const OAUTH_COOKIE = 'la_whoop_oauth';

/** Starts WHOOP OAuth2 (authorization code). Tokens are exchanged on the server only. */
export async function GET(request: NextRequest) {
  const origin = requestOrigin(request);
  const back = (q: string) => NextResponse.redirect(new URL('/settings/connectors?whoop=' + q, origin), 303);
  const session = await readSessionUser(request);
  if (!session.user || !session.client) return applyPendingCookies(NextResponse.redirect(new URL('/login', origin), 303), session.pendingCookies);
  const env = readWhoopEnv();
  if (!whoopConfigured(env)) return applyPendingCookies(back('not_configured'), session.pendingCookies);

  if (env.fixture) {
    // TEST only: a synthetic connection that never calls WHOOP.
    try {
      await saveWhoopTokens(session.client, env, session.user.id,
        { access: 'fixture-access', refresh: 'fixture-refresh', expiresAt: new Date(Date.now() + 3600_000) }, true);
      await syncWhoopForUser(session.client, env, session.user.id);
      return applyPendingCookies(back('connected'), session.pendingCookies);
    } catch {
      return applyPendingCookies(back('error'), session.pendingCookies);
    }
  }

  // WHOOP requires a state of at least 8 characters. Its docs describe the plain authorization-code flow
  // for a confidential client, so no PKCE parameters are sent.
  const state = randomBytes(24).toString('base64url');
  const redirectUri = env.redirectUri ?? origin + '/api/connectors/whoop/callback';
  const url = new URL(WHOOP_AUTHORIZE_URL);
  url.search = new URLSearchParams({
    response_type: 'code', client_id: env.clientId ?? '', redirect_uri: redirectUri, scope: WHOOP_SCOPE, state,
  }).toString();
  const response = NextResponse.redirect(url, 303);
  response.cookies.set(OAUTH_COOKIE, state + '.' + session.user.id, {
    httpOnly: true, secure: origin.startsWith('https://'), sameSite: 'lax', path: '/api/connectors/whoop', maxAge: 600,
  });
  return applyPendingCookies(response, session.pendingCookies);
}
