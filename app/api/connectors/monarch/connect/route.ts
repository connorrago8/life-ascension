import { NextResponse, type NextRequest } from 'next/server';
import { sameOrigin } from '../../../../../lib/oura/server';
import { requestOrigin } from '../../../../../lib/requestOrigin';
import { applyPendingCookies, readSessionUser } from '../../../../../lib/supabaseServer';
import { MonarchError } from '../../../../../lib/monarch/sync';
import { readMonarchEnv, saveMonarchToken, syncMonarchForUser } from '../../../../../lib/monarch/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Connect Monarch. TEST fixture: synthetic connection. Live: a Monarch session token, encrypted on the server. */
export async function POST(request: NextRequest) {
  const session = await readSessionUser(request);
  const reply = (body: object, status = 200) =>
    applyPendingCookies(NextResponse.json(body, { status, headers: { 'Cache-Control': 'no-store' } }), session.pendingCookies);
  if (!session.configured) return reply({ error: 'not_configured' }, 503);
  if (!session.user || !session.client) return reply({ error: 'Sign in required' }, 401);
  if (!sameOrigin(request, requestOrigin(request))) return reply({ error: 'Forbidden' }, 403);
  const companion = await session.client.rpc('finance_caller_is_companion');
  if (companion.data === true) return reply({ error: 'forbidden' }, 403);
  const env = readMonarchEnv();
  if (!env.key) return reply({ error: 'not_configured' }, 503);
  let token = 'fixture-token';
  if (!env.fixture) {
    const body = await request.json().catch(() => ({})) as { token?: unknown };
    token = typeof body.token === 'string' ? body.token.trim() : '';
    if (!/^[A-Za-z0-9._-]{20,400}$/.test(token)) return reply({ error: 'invalid_token' }, 400);
  }
  try {
    await saveMonarchToken(session.client, env, session.user.id, token, env.fixture);
  } catch (e) {
    if (e instanceof MonarchError && e.code === 'forbidden') return reply({ error: 'forbidden' }, 403);
    return reply({ error: 'import_failed' }, 500);
  }
  const outcome = await syncMonarchForUser(session.client, env, session.user.id);
  return reply({ connected: true, sync: outcome });
}
