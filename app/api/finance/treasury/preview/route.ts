import { QUIET_DAYS_TEST_KEY } from '../../../../../lib/finance/quietDaysTest';
import { createClient } from '@supabase/supabase-js';
import { NextRequest, NextResponse } from 'next/server';
import { shiftDate } from '../../../../../lib/ascension/dates';
import { evaluateTreasuryRule } from '../../../../../lib/finance/treasury';
import { mapTreasuryDefinition, treasuryDataForPeriod, treasuryToday, type TreasuryPeriod } from '../../../../../lib/finance/treasurySync';
import { applyPendingCookies, readSessionUser } from '../../../../../lib/supabaseServer';
import { readServerSupabaseConfig } from '../../../../../lib/supabaseRuntimeConfig';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function periodsForPreview(cadence: string, month: TreasuryPeriod): TreasuryPeriod[] {
  if (cadence === 'daily') {
    const rows: TreasuryPeriod[] = [];
    for (let day = month.from; day <= month.through; day = shiftDate(day, 1)) rows.push({ from: day, through: day });
    return rows;
  }
  if (cadence === 'weekly') {
    const rows: TreasuryPeriod[] = [];
    for (let start = month.from; start <= month.through; start = shiftDate(start, 1)) {
      const weekday = new Date(`${start}T12:00:00Z`).getUTCDay();
      if (weekday !== 1) continue;
      const end = shiftDate(start, 6);
      if (end <= month.through) rows.push({ from: start, through: end });
    }
    return rows;
  }
  return [month];
}

export async function POST(request: NextRequest) {
  const session = await readSessionUser(request);
  const reply = (body: Record<string, unknown>, status = 200) => applyPendingCookies(
    NextResponse.json(body, { status, headers: { 'Cache-Control': 'private, no-store' } }), session.pendingCookies,
  );
  if (!session.configured) return reply({ error: 'Server not configured' }, 503);
  if (!session.user) return reply({ error: 'Sign-in required' }, 401);
  const config = await readServerSupabaseConfig();
  if (!config) return reply({ error: 'Server not configured' }, 503);
  const db = createClient(config.url, config.key, { auth: { persistSession: false, autoRefreshToken: false } });
  const bond = await db.from('companion_bonds').select('id').eq('companion_id', session.user.id).eq('status', 'active').maybeSingle();
  if (bond.error) return reply({ error: 'Treasury preview could not run.' }, 500);
  if (bond.data) return reply({ error: 'Finance import is owner-only' }, 403);

  const today = treasuryToday();
  const current = new Date(`${today}T12:00:00Z`);
  const monthStart = new Date(Date.UTC(current.getUTCFullYear(), current.getUTCMonth() - 1, 1)).toISOString().slice(0, 10);
  const monthEnd = new Date(Date.UTC(current.getUTCFullYear(), current.getUTCMonth(), 0)).toISOString().slice(0, 10);
  const fromLookback = shiftDate(monthStart, -120);
  const [defs, txns, balances, coverage, bills] = await Promise.all([
    db.from('treasury_quest_defs').select('*').eq('owner_id', session.user.id).neq('quest_key', QUIET_DAYS_TEST_KEY),
    db.from('finance_transactions').select('posted_on,category,merchant,account_label,amount,pending').eq('owner_id', session.user.id).gte('posted_on', fromLookback).lte('posted_on', monthEnd).limit(10000),
    db.from('finance_account_snapshots').select('account_label,observed_on,balance').eq('owner_id', session.user.id).gte('observed_on', fromLookback).lte('observed_on', monthEnd).limit(2000),
    db.from('finance_treasury_sync_coverage').select('date_from,date_through,account_labels').eq('owner_id', session.user.id).lte('date_from', monthEnd).gte('date_through', fromLookback).limit(200),
    db.from('finance_card_accounts').select('id,issuer,due_day,minimum_payment,verified').eq('owner_id', session.user.id).eq('verified', true).limit(200),
  ]);
  if ([defs, txns, balances, coverage, bills].some((row) => row.error)) return reply({ error: 'Treasury preview could not run.' }, 500);

  const month = { from: monthStart, through: monthEnd };
  const results = (defs.data ?? []).map((raw) => {
    const definition = mapTreasuryDefinition(raw as Record<string, unknown>);
    const periods = periodsForPreview(definition.cadence, month);
    let xp = 0;
    let matched = 0;
    let missing = 0;
    let pending = 0;
    for (const period of periods) {
      const account = typeof definition.params.account === 'string' ? definition.params.account : undefined;
      const data = treasuryDataForPeriod({
        transactions: (txns.data ?? []) as Record<string, unknown>[],
        balances: (balances.data ?? []) as Record<string, unknown>[],
        coverage: (coverage.data ?? []) as { date_from: string; date_through: string; account_labels: string[] }[],
        bills: (bills.data ?? []) as Record<string, unknown>[],
        period,
        configuredAccount: account,
      });
      const evaluation = evaluateTreasuryRule(definition, data, period);
      xp += evaluation.xp;
      if (evaluation.status === 'matched') matched += 1;
      if (evaluation.status === 'data_missing') missing += 1;
      if (evaluation.status === 'pending_verification') pending += 1;
    }
    const status = definition.paused || !definition.active ? 'paused' : matched ? 'matched' : pending ? 'pending_verification' : missing ? 'data_missing' : 'not_matched';
    return { key: definition.key, name: definition.name, xp, status };
  });
  return reply({ from: monthStart, through: monthEnd, totalXp: results.reduce((sum, row) => sum + row.xp, 0), quests: results });
}
