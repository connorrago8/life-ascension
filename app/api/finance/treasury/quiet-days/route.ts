import { createClient } from '@supabase/supabase-js';
import { NextRequest, NextResponse } from 'next/server';
import { evaluateTreasury } from '../../../../../lib/treasury/engine.mjs';
import { evaluateMastery } from '../../../../../lib/treasury/mastery.mjs';
import { applyPendingCookies, readSessionUser } from '../../../../../lib/supabaseServer';
import { treasuryEvaluationPeriod, treasuryToday } from '../../../../../lib/finance/treasurySync';
import { QUIET_DAYS_TEST_ACCOUNT, quietDaysEvidence, quietDaysHostedTestEnabled, quietDaysTestEnabled } from '../../../../../lib/finance/quietDaysTest';
import { shiftDate } from '../../../../../lib/ascension/dates';

export const runtime = 'nodejs';

export async function POST(request: NextRequest) {
  const local = quietDaysTestEnabled();
  if (!local && !quietDaysHostedTestEnabled()) return new NextResponse(null, { status: 404 });
  const session = await readSessionUser(request);
  const reply = (body: Record<string, unknown>, status = 200) => applyPendingCookies(
    NextResponse.json(body, { status, headers: { 'Cache-Control': 'private, no-store' } }), session.pendingCookies,
  );
  const fail = () => reply({ error: 'Quiet Days could not verify this week.' }, 503);
  if (!session.user || !session.client) return reply({ error: 'Sign-in required.' }, 401);
  if (!local) {
    const { data, error } = await session.client.rpc('finance_quiet_days_evaluate_playtest');
    if (error?.code === '42501') return reply({ error: 'Quiet Days is owner-only.' }, 403);
    if (error || !data) return fail();
    return reply(data);
  }
  const owner = session.user.id;
  const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const [bond, enrollment] = await Promise.all([
    db.from('companion_bonds').select('id').eq('companion_id', owner).eq('status', 'active').limit(1),
    db.from('treasury_quiet_days_test').select('eligible_from,tier,mastery_tier').eq('owner_id', owner).maybeSingle(),
  ]);
  if (bond.error || enrollment.error) return fail();
  if (bond.data.length || !enrollment.data) return reply({ error: 'Quiet Days is owner-only.' }, 403);
  const progress = enrollment.data;
  const period = treasuryEvaluationPeriod('weekly', treasuryToday());
  const display = async (week: { main: boolean; recovery: boolean; xp: number }, status?: string) => {
    const updated = await db.from('treasury_quiet_days_test').select('tier,mastery_tier').eq('owner_id', owner).single();
    if (updated.error) return fail();
    return reply({
      status: status ?? (week.main ? 'completed' : week.recovery ? 'recovered' : 'missed'),
      xp: week.xp, tier: updated.data.tier, masteryTier: updated.data.mastery_tier, week: period.from,
    });
  };
  const pending = (status: string) => display({ main: false, recovery: false, xp: 0 }, status);
  if (period.from < progress.eligible_from) return pending('waiting');

  const [weeks, coverage] = await Promise.all([
    db.from('treasury_quiet_days_weeks').select('start_date,tier,main,recovery,xp')
      .eq('owner_id', owner).lte('start_date', period.from).gte('start_date', shiftDate(period.from, -49))
      .order('start_date', { ascending: false }),
    db.from('finance_treasury_sync_coverage').select('source_request_id').eq('owner_id', owner)
      .eq('date_from', period.from).eq('date_through', period.through)
      .eq('account_labels', '{' + QUIET_DAYS_TEST_ACCOUNT + '}').order('recorded_at', { ascending: false }).limit(1).maybeSingle(),
  ]);
  if (weeks.error || coverage.error) return fail();
  if (weeks.data[0]?.start_date === period.from) return display(weeks.data[0]);
  if (!coverage.data) return pending('data_missing');
  const importId = coverage.data.source_request_id;
  const [rows, imported] = await Promise.all([
    db.from('finance_transactions').select('posted_on,amount,category,pending')
      .eq('owner_id', owner).eq('import_id', importId).eq('account_label', QUIET_DAYS_TEST_ACCOUNT)
      .gte('posted_on', period.from).lte('posted_on', period.through).limit(1000),
    db.from('finance_import_log').select('inserted_count,updated_count,unchanged_count')
      .eq('owner_id', owner).eq('request_id', importId).single(),
  ]);
  if (rows.error || imported.error) return fail();
  const expectedRows = imported.data.inserted_count + imported.data.updated_count;
  if (imported.data.unchanged_count > 0 || rows.data.length !== expectedRows || rows.data.length === 1000) {
    return pending('data_missing');
  }

  const consecutiveMisses = weeks.data[0]?.start_date === shiftDate(period.from, -7) && !weeks.data[0].main
    && weeks.data[1]?.start_date === shiftDate(period.from, -14) && !weeks.data[1].main ? 2 : 0;
  const evaluation = evaluateTreasury({
    funding: { complete: true, availableCents: 0, reserveRecoveryCents: 0 },
    quiet: { days: quietDaysEvidence(period.from, rows.data), startDate: period.from, tier: progress.tier, consecutiveMisses },
    budget: undefined, payday: undefined, reserve: undefined,
  });
  const quiet = evaluation.results?.quiet;
  if (quiet?.status !== 'evaluated') return pending('pending_verification');
  const mastery = evaluateMastery({
    tier: progress.tier,
    masteryTier: progress.mastery_tier,
    weeks: [
      ...weeks.data.slice().reverse().map((week) => ({ startDate: week.start_date, tier: week.tier, main: week.main, finalized: true })),
      { startDate: period.from, tier: progress.tier, main: quiet.main, finalized: true },
    ],
  });
  const receipt = { p_week: period.from, p_tier: progress.tier, p_main: quiet.main, p_recovery: quiet.recovery,
    p_next_tier: mastery.tier,
  };
  const finished = await db.rpc('finance_quiet_days_finish_test', { ...receipt, p_owner: owner });
  if (finished.error) return fail();
  return display(finished.data);
}
