import { playtestSupabaseRef } from '../../../../../lib/playtestDeployment.mjs';
import { QUIET_DAYS_TEST_KEY, quietDaysTestEnabled } from '../../../../../lib/finance/quietDaysTest';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { financeImportStatus, handleMonarchImport, type ImportResult } from '../../../../../lib/finance/monarchImport';
import { readServerSupabaseConfig } from '../../../../../lib/supabaseRuntimeConfig';
import { cronSecretMatches } from '../../../../../lib/push/deliver';
import { MONEY_QUEST_KEYS, evaluateTreasuryRule } from '../../../../../lib/finance/treasury';
import { mapTreasuryDefinition, treasuryDataForPeriod, treasuryPeriodsToRecheck, treasuryToday } from '../../../../../lib/finance/treasurySync';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * POST /api/finance/transactions/import
 * Authorization: Bearer la_fin_<64 hex>
 * Body: { request_id, source: "monarch_mcp", transactions: [{ id, date, merchant, category, account_label, amount, pending? }] }
 * The token is hashed before it reaches the database. Amounts are not logged.
 */
export async function POST(request: Request) {
  if (playtestSupabaseRef(process.env)) {
    return Response.json({ error: 'Live transaction imports are disabled for playtest.' }, { status: 403 });
  }
  return handleMonarchImport(request, {
    importRows: async (tokenHash, body) => {
      if (body.coverage && (!quietDaysTestEnabled() || !cronSecretMatches(
        request.headers.get('x-treasury-test-authorization'), process.env.CRON_SECRET,
      ))) return { ok: false, status: 403, error: 'Trusted TEST coverage authorization required' };
      const config = await readServerSupabaseConfig();
      if (!config) return { ok: false, status: 503, error: 'Server not configured' };
      const db = createClient(config.url, config.key, {
        auth: { persistSession: false, autoRefreshToken: false },
      });
      const { data, error } = await db.rpc('import_monarch_transactions', {
        p_token_hash: tokenHash,
        p_request_id: body.request_id,
        p_rows: body.transactions,
      });
      if (error) {
        console.error('finance import failed', error.code ?? 'unknown');
        const mapped = financeImportStatus(error.message, error.code);
        return { ok: false, status: mapped.status, error: mapped.error };
      }
      const result = data as ImportResult | null;
      if (!result || result.ok !== true || typeof result.request_id !== 'string') {
        return { ok: false, status: 500, error: 'Could not import transactions' };
      }
      if (body.coverage) {
        const treasuryDb = createClient(config.url, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
          auth: { persistSession: false, autoRefreshToken: false },
        });
        const token = await treasuryDb.from('finance_ingest_tokens').select('owner_id')
          .eq('token_hash', tokenHash).is('revoked_at', null).maybeSingle();
        if (token.error || !token.data?.owner_id) {
          console.error('finance coverage owner lookup failed', token.error?.code ?? 'unknown');
          return { ok: false, status: 403, error: 'Finance coverage could not be recorded' };
        }
        const coverage = await treasuryDb.rpc('finance_treasury_record_sync', {
          p_owner: token.data.owner_id,
          p_request_id: body.request_id,
          p_date_from: body.coverage.from,
          p_date_through: body.coverage.through,
          p_accounts: body.coverage.accounts,
          p_snapshots: body.account_snapshots ?? [],
        });
        if (coverage.error) {
          console.error('finance coverage record failed', coverage.error.code ?? 'unknown');
          return { ok: false, status: 500, error: 'Finance coverage could not be recorded' };
        }
        const refreshed = await refreshTreasuryResults(treasuryDb, token.data.owner_id, body.coverage.from, body.coverage.through);
        if (!refreshed) return { ok: false, status: 500, error: 'Treasury rules could not be refreshed' };
        result.treasury_coverage_recorded = true;
      }
      return { ok: true, result };
    },
  });
}

/** Re-evaluates the last synced period after the private import commits. */
async function refreshTreasuryResults(db: SupabaseClient<any>, ownerId: string, from: string, through: string): Promise<boolean> {
  const today = treasuryToday();
  const recurringLookback = new Date(`${today}T12:00:00Z`);
  recurringLookback.setUTCDate(recurringLookback.getUTCDate() - 120);
  const recurringStart = recurringLookback.toISOString().slice(0, 10);
  const lookbackDate = recurringStart;
  const [definitionResult, transactionResult, snapshotResult, coverageResult, billResult] = await Promise.all([
    db.from('treasury_quest_defs').select('*').eq('owner_id', ownerId).neq('quest_key', QUIET_DAYS_TEST_KEY),
    db.from('finance_transactions').select('posted_on,category,merchant,account_label,amount,pending').eq('owner_id', ownerId).gte('posted_on', lookbackDate).lte('posted_on', through).limit(10000),
    db.from('finance_account_snapshots').select('account_label,observed_on,balance').eq('owner_id', ownerId).gte('observed_on', lookbackDate).lte('observed_on', through).limit(2000),
    db.from('finance_treasury_sync_coverage').select('date_from,date_through,account_labels').eq('owner_id', ownerId).lte('date_from', through).gte('date_through', lookbackDate).limit(200),
    db.from('finance_card_accounts').select('id,issuer,due_day,minimum_payment,verified').eq('owner_id', ownerId).eq('verified', true).limit(200),
  ]);
  if (definitionResult.error || transactionResult.error || snapshotResult.error || coverageResult.error || billResult.error) return false;
  for (const raw of definitionResult.data ?? []) {
    const definition = mapTreasuryDefinition(raw as Record<string, unknown>);
    if ((MONEY_QUEST_KEYS as readonly string[]).includes(definition.key)) continue;
    const account = typeof definition.params.account === 'string' ? definition.params.account : undefined;
    const periods = treasuryPeriodsToRecheck({ cadence: definition.cadence, today, importedFrom: from, importedThrough: through });
    for (const period of periods) {
      const data = treasuryDataForPeriod({
        transactions: (transactionResult.data ?? []) as Record<string, unknown>[],
        balances: (snapshotResult.data ?? []) as Record<string, unknown>[],
        coverage: (coverageResult.data ?? []) as { date_from: string; date_through: string; account_labels: string[] }[],
        bills: (billResult.data ?? []) as Record<string, unknown>[],
        period,
        configuredAccount: account,
      });
      const evaluation = evaluateTreasuryRule(definition, data, period);
      const rpc = db.rpc as unknown as (name: string, args: Record<string, unknown>) => Promise<{ error: { code?: string } | null }>;
      const { error } = await rpc('finance_treasury_record_result', {
        p_owner: ownerId,
        p_key: definition.key,
        p_period_start: period.from,
        p_period_end: period.through,
        p_status: evaluation.status,
        p_xp: evaluation.xp,
      });
      if (error) return false;
    }
  }
  return true;
}
