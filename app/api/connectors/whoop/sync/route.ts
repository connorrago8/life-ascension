import { NextResponse, type NextRequest } from 'next/server';
import { readWhoopEnv, sameOrigin, syncWhoopForUser } from '../../../../../lib/whoop/server';
import { requestOrigin } from '../../../../../lib/requestOrigin';
import { applyPendingCookies, readSessionUser } from '../../../../../lib/supabaseServer';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** "Sync now" and the app-open auto sync. Signed-in owner only; XP rules live in SQL. */
export async function POST(request: NextRequest) {
  const session = await readSessionUser(request);
  const reply = (body: object, status = 200) =>
    applyPendingCookies(NextResponse.json(body, { status, headers: { 'Cache-Control': 'no-store' } }), session.pendingCookies);
  if (!session.configured) return reply({ error: 'Server not configured' }, 503);
  if (!session.user || !session.client) return reply({ error: 'Sign in required' }, 401);
  if (!sameOrigin(request, requestOrigin(request))) return reply({ error: 'Forbidden' }, 403);
  const outcome = await syncWhoopForUser(session.client, readWhoopEnv(), session.user.id);
  return reply(outcome, outcome.status === 'ok' ? 200 : outcome.error === 'rate_limited' ? 429 : 502);
}

export async function GET() {
  return NextResponse.json({ error: 'Use POST' }, { status: 405, headers: { Allow: 'POST' } });
}
