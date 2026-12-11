import { NextRequest, NextResponse } from 'next/server';
import { applyPendingCookies, readSessionUser } from '../../../../lib/supabaseServer';
import { paidAiEnabled, photoExperimentEnabled } from '../../../../lib/nutrition/config';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  const session = await readSessionUser(request);
  if (!session.user) {
    return applyPendingCookies(NextResponse.json({ error: 'Sign-in required' }, { status: 401 }), session.pendingCookies);
  }
  return applyPendingCookies(NextResponse.json({
    photo: photoExperimentEnabled(),
    paidAi: paidAiEnabled(),
  }), session.pendingCookies);
}
