import { NextResponse, type NextRequest } from 'next/server';
import { createHash, randomBytes } from 'node:crypto';
import { OURA_AUTHORIZE_URL, OURA_SCOPE } from '../../../../../lib/oura/sleep';
import { ouraConfigured, readOuraEnv, saveOuraTokens, syncOuraForUser } from '../../../../../lib/oura/server';
import { requestOrigin } from '../../../../../lib/requestOrigin';
import { applyPendingCookies, readSessionUser } from '../../../../../lib/supabaseServer';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const OAUTH_COOKIE = 'la_oura_oauth';

/** Starts Oura OAuth2 (authorization code + PKCE). Tokens are exchanged on the server only. */
export async function GET(request: NextRequest) {
  const origin = requestOrigin(request);
  const back = (q: string) => NextResponse.redirect(new URL('/settings/connectors?oura=' + q, origin), 303);
  const session = await readSessionUser(request);
  if (!session.user || !session.client) return applyPendingCookies(NextResponse.redirect(new URL('/login', origin), 303), session.pendingCookies);
  const env = readOuraEnv();
  if (!ouraConfigured(env)) return applyPendingCookies(back('not_configured'), session.pendingCookies);

  if (env.fixture) {
    // TEST only: a synthetic connection that never calls Oura.
    try {
      await saveOuraTokens(session.client, env, session.user.id,
        { access: 'fixture-access', refresh: 'fixture-refresh', expiresAt: new Date(Date.now() + 86400_000) }, true);
      await syncOuraForUser(session.client, env, session.user.id);
      return applyPendingCookies(back('connected'), session.pendingCookies);
    } catch {
      return applyPendingCookies(back('error'), session.pendingCookies);
    }
  }

  const state = randomBytes(24).toString('base64url');
  const verifier = randomBytes(48).toString('base64url');
  const challenge = createHash('sha256').update(verifier).digest('base64url');
  const redirectUri = env.redirectUri ?? origin + '/api/connectors/oura/callback';
  const url = new URL(OURA_AUTHORIZE_URL);
  url.search = new URLSearchParams({
    response_type: 'code', client_id: env.clientId ?? '', redirect_uri: redirectUri, scope: OURA_SCOPE,
    state, code_challenge: challenge, code_challenge_method: 'S256',
  }).toString();
  const response = NextResponse.redirect(url, 303);
  response.cookies.set(OAUTH_COOKIE, state + '.' + verifier + '.' + session.user.id, {
    httpOnly: true, secure: origin.startsWith('https://'), sameSite: 'lax', path: '/api/connectors/oura', maxAge: 600,
  });
  return applyPendingCookies(response, session.pendingCookies);
}
