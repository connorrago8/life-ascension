import { NextResponse, type NextRequest } from 'next/server';
import { timingSafeEqual } from 'node:crypto';
import { requestTokens } from '../../../../../lib/oura/sleep';
import { ouraConfigured, readOuraEnv, saveOuraTokens, syncOuraForUser } from '../../../../../lib/oura/server';
import { requestOrigin } from '../../../../../lib/requestOrigin';
import { applyPendingCookies, readSessionUser } from '../../../../../lib/supabaseServer';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const OAUTH_COOKIE = 'la_oura_oauth';

function same(a: string, b: string): boolean {
  const x = Buffer.from(a); const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

/** Oura redirects here. Checks state + PKCE, stores encrypted tokens, runs a first sync. */
export async function GET(request: NextRequest) {
  const origin = requestOrigin(request);
  const session = await readSessionUser(request);
  const finish = (q: string) => {
    const response = NextResponse.redirect(new URL('/settings/connectors?oura=' + q, origin), 303);
    response.cookies.set(OAUTH_COOKIE, '', { path: '/api/connectors/oura', maxAge: 0 });
    return applyPendingCookies(response, session.pendingCookies);
  };
  if (!session.user || !session.client) return finish('sign_in');
  const env = readOuraEnv();
  if (!ouraConfigured(env) || !env.clientId || !env.clientSecret) return finish('not_configured');
  const params = request.nextUrl.searchParams;
  if (params.get('error')) return finish('denied');
  const [state, verifier, owner] = (request.cookies.get(OAUTH_COOKIE)?.value ?? '').split('.');
  const code = params.get('code') ?? '';
  if (!state || !verifier || owner !== session.user.id || !same(state, params.get('state') ?? '') || !code || code.length > 512) {
    return finish('error');
  }
  try {
    const tokens = await requestTokens(fetch, {
      grant_type: 'authorization_code', code, code_verifier: verifier,
      redirect_uri: env.redirectUri ?? origin + '/api/connectors/oura/callback',
      client_id: env.clientId, client_secret: env.clientSecret,
    }, { tokenUrl: env.tokenUrl, fallbackTokenUrl: env.tokenFallbackUrl });
    await saveOuraTokens(session.client, env, session.user.id, tokens);
    await syncOuraForUser(session.client, env, session.user.id);
    return finish('connected');
  } catch {
    return finish('error');
  }
}
