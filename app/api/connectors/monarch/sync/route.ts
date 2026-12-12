import { NextResponse, type NextRequest } from 'next/server';
import { sameOrigin } from '../../../../../lib/oura/server';
import { requestOrigin } from '../../../../../lib/requestOrigin';
import { applyPendingCookies, readSessionUser } from '../../../../../lib/supabaseServer';
import { readMonarchEnv, syncMonarchForUser } from '../../../../../lib/monarch/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Sync now + app-open auto sync. Signed-in owner only; quest rules and XP live in SQL. */
export async function POST(request: NextRequest) {
  const session = await readSessionUser(request);
  const reply = (body: object, status = 200) =>
    applyPendingCookies(NextResponse.json(body, { status, headers: { 'Cache-Control': 'no-store' } }), session.pendingCookies);
  if (!session.configured) return reply({ error: 'Server not configured' }, 503);
  if (!session.user || !session.client) return reply({ error: 'Sign in required' }, 401);
  if (!sameOrigin(request, requestOrigin(request))) return reply({ error: 'Forbidden' }, 403);
  const outcome = await syncMonarchForUser(session.client, readMonarchEnv(), session.user.id);
  return reply(outcome, outcome.status === 'ok' ? 200 : 502);
}
