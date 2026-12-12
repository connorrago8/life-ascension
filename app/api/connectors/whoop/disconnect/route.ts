import { NextResponse, type NextRequest } from 'next/server';
import { readWhoopEnv, revokeWhoopAccess, sameOrigin } from '../../../../../lib/whoop/server';
import { requestOrigin } from '../../../../../lib/requestOrigin';
import { applyPendingCookies, readSessionUser } from '../../../../../lib/supabaseServer';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Revokes WHOOP access (best effort) and deletes the stored tokens. Sleep and activity history and earned XP stay. */
export async function POST(request: NextRequest) {
  const session = await readSessionUser(request);
  const reply = (body: object, status = 200) =>
    applyPendingCookies(NextResponse.json(body, { status, headers: { 'Cache-Control': 'no-store' } }), session.pendingCookies);
  if (!session.user || !session.client) return reply({ error: 'Sign in required' }, 401);
  if (!sameOrigin(request, requestOrigin(request))) return reply({ error: 'Forbidden' }, 403);
  await revokeWhoopAccess(session.client, readWhoopEnv(), session.user.id);
  const { error } = await session.client.rpc('whoop_disconnect');
  if (error) return reply({ error: 'Could not disconnect' }, 500);
  return reply({ ok: true });
}
