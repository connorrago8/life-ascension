import { NextResponse, type NextRequest } from 'next/server';
import { timingSafeEqual } from 'node:crypto';
import { requestTokens } from '../../../../../lib/whoop/sleep';
import { readWhoopEnv, saveWhoopTokens, syncWhoopForUser, whoopConfigured } from '../../../../../lib/whoop/server';
import { requestOrigin } from '../../../../../lib/requestOrigin';
import { applyPendingCookies, readSessionUser } from '../../../../../lib/supabaseServer';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const OAUTH_COOKIE = 'la_whoop_oauth';

function same(a: string, b: string): boolean {
  const x = Buffer.from(a); const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

/** WHOOP redirects here. Checks state, stores encrypted tokens, runs a first sync. */
export async function GET(request: NextRequest) {
  const origin = requestOrigin(request);
  const session = await readSessionUser(request);
  const finish = (q: string) => {
    const response = NextResponse.redirect(new URL('/settings/connectors?whoop=' + q, origin), 303);
    response.cookies.set(OAUTH_COOKIE, '', { path: '/api/connectors/whoop', maxAge: 0 });
    return applyPendingCookies(response, session.pendingCookies);
  };
  if (!session.user || !session.client) return finish('sign_in');
  const env = readWhoopEnv();
  if (!whoopConfigured(env) || !env.clientId || !env.clientSecret) return finish('not_configured');
  const params = request.nextUrl.searchParams;
  if (params.get('error')) return finish('denied');
  const [state, owner] = (request.cookies.get(OAUTH_COOKIE)?.value ?? '').split('.');
  const code = params.get('code') ?? '';
  if (!state || owner !== session.user.id || !same(state, params.get('state') ?? '') || !code || code.length > 512) {
    return finish('error');
  }
  try {
    const tokens = await requestTokens(fetch, {
      grant_type: 'authorization_code', code,
      redirect_uri: env.redirectUri ?? origin + '/api/connectors/whoop/callback',
      client_id: env.clientId, client_secret: env.clientSecret,
    });
    await saveWhoopTokens(session.client, env, session.user.id, tokens);
    await syncWhoopForUser(session.client, env, session.user.id);
    return finish('connected');
  } catch {
    return finish('error');
  }
}
