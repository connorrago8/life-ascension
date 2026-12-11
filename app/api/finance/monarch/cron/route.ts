import { playtestSupabaseRef } from '../../../../../lib/playtestDeployment.mjs';
import { createClient } from '@supabase/supabase-js';
import { gameDayParts } from '../../../../../lib/questStreak';
import {
  FINANCE_IMPORT_PATH, FINANCE_TOKEN_PATTERN, hashFinanceToken, type ImportResult,
} from '../../../../../lib/finance/monarchImport';
import { MonarchSignInRequired, syncMonarch } from '../../../../../lib/finance/monarchSync';
import { quietDaysTestEnabled } from '../../../../../lib/finance/quietDaysTest';
import { cronSecretMatches } from '../../../../../lib/push/deliver';
import { readServerSupabaseConfig } from '../../../../../lib/supabaseRuntimeConfig';
import { POST as importTransactions } from '../../transactions/import/route';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const testProject = 'https://njqwwimzrsunheehnnnt.supabase.co';

function reply(body: object, status = 200) {
  return Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });
}

export async function GET(request: Request) {
  if (playtestSupabaseRef(process.env)) return reply({ configured: false });
  if (!cronSecretMatches(request.headers.get('authorization'), process.env.CRON_SECRET)) {
    return reply({ error: 'Unauthorized' }, 401);
  }
  const fixture = process.env.MONARCH_SYNC_TEST_FIXTURE;
  const localTest = quietDaysTestEnabled();
  if ((!localTest && process.env.VERCEL_ENV !== 'preview') || !fixture) return reply({ configured: false });
  if (!['pending', 'posted', 'sign_in_required', 'source_failed'].includes(fixture)) {
    return reply({ error: 'Invalid synthetic fixture' }, 503);
  }

  const config = await readServerSupabaseConfig();
  const token = process.env.MONARCH_SYNC_FINANCE_TOKEN;
  if (!config || (!localTest && config.url.replace(/\/$/, '') !== testProject) || !token || !FINANCE_TOKEN_PATTERN.test(token)) {
    return reply({ error: 'TEST sync is not configured' }, 503);
  }
  const db = createClient(config.url, config.key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const startedAt = new Date();
  const date = gameDayParts(startedAt).date;
  const outcome = await syncMonarch({
    async pull() {
      if (fixture === 'sign_in_required') throw new MonarchSignInRequired();
      if (fixture === 'source_failed') throw new Error('Synthetic source failure');
      return {
        transactions: [{
          id: `synthetic-monarch-${date}`, date, merchant: 'Synthetic Monarch Grocery',
          category: 'Groceries', accountLabel: 'Synthetic TEST Account', amount: -12.34,
          pending: fixture === 'pending',
        }],
      };
    },
  }, async body => {
    const response = await importTransactions(new Request(new URL(FINANCE_IMPORT_PATH, request.url), {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }));
    if (!response.ok) throw new Error('Finance import rejected');
    return response.json() as Promise<ImportResult>;
  });
  const success = outcome.status === 'success' ? outcome : null;
  const { error } = await db.rpc('record_finance_monarch_sync', {
    p_token_hash: hashFinanceToken(token),
    p_started_at: startedAt.toISOString(),
    p_status: outcome.status,
    p_inserted: success?.inserted ?? 0,
    p_updated: success?.updated ?? 0,
    p_report: success?.report ?? null,
  });
  if (error) return reply({ error: 'Could not record sync status' }, 503);
  return reply({ status: outcome.status }, success ? 200 : 502);
}
