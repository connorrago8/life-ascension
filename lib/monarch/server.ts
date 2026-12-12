import { randomUUID } from 'node:crypto';
import type { SupabaseClient } from '@supabase/supabase-js';
import { decryptToken, encryptToken, parseTokenKey } from '../oura/tokenCrypto';
import { gameDayParts } from '../questStreak';
import {
  MonarchError, mapMonarchBills, mapMonarchTransactions, monarchReport, monarchWindow, syntheticMonarchPull, type MonarchPull,
} from './sync';

const TEST_HOST = 'njqwwimzrsunheehnnnt.supabase.co';
export const MONARCH_GRAPHQL_URL = 'https://api.monarch.com/graphql';

export type MonarchEnv = { key: Buffer | null; fixture: boolean };

/** MONARCH_TEST_FIXTURE=1 swaps Monarch for synthetic data: never on Production, only on the TEST project. */
export function readMonarchEnv(env: Record<string, string | undefined> = process.env): MonarchEnv {
  let testProject = false;
  try { testProject = new URL(env.NEXT_PUBLIC_SUPABASE_URL ?? '').hostname === TEST_HOST; } catch { testProject = false; }
  return {
    key: parseTokenKey(env.MONARCH_TOKEN_ENCRYPTION_KEY),
    fixture: env.MONARCH_TEST_FIXTURE === '1' && env.VERCEL_ENV !== 'production' && testProject,
  };
}

export async function saveMonarchToken(db: SupabaseClient, env: MonarchEnv, ownerId: string, token: string, fixture: boolean) {
  if (!env.key) throw new MonarchError('not_configured');
  const { error } = await db.rpc('monarch_save_connection', { p_token: encryptToken(env.key, ownerId, token, 'monarch'), p_fixture: fixture });
  if (error) throw new MonarchError(error.code === '42501' ? 'forbidden' : 'import_failed');
}

async function gql(token: string, query: string, variables: Record<string, unknown>) {
  const res = await fetch(MONARCH_GRAPHQL_URL, {
    method: 'POST',
    headers: { Authorization: 'Token ' + token, 'Content-Type': 'application/json', 'Client-Platform': 'web' },
    body: JSON.stringify({ query, variables }),
    cache: 'no-store',
  });
  if (res.status === 401 || res.status === 403) throw new MonarchError('sign_in_required');
  if (!res.ok) throw new MonarchError('source_failed');
  const body = await res.json() as { data?: Record<string, unknown>; errors?: unknown[] };
  if (!body.data) throw new MonarchError('source_failed');
  return body.data;
}

/** Live Monarch pull (unofficial GraphQL API used by community clients). Verify with a real session before enabling. */
export async function pullMonarchLive(token: string, from: string, through: string): Promise<MonarchPull> {
  const tx = await gql(token, 'query LA($filters: TransactionFilterInput, $limit: Int) { allTransactions(filters: $filters) { results(offset: 0, limit: $limit) { id amount pending date plaidName merchant { name } category { name } account { displayName } } } }',
    { filters: { startDate: from, endDate: through }, limit: 2000 });
  const results = ((tx.allTransactions as { results?: unknown[] } | undefined)?.results ?? []) as never[];
  let bills: MonarchPull['bills'] = [];
  try {
    const rec = await gql(token, 'query LARecurring($startDate: Date!, $endDate: Date!) { recurringTransactionItems(startDate: $startDate, endDate: $endDate) { date amount isPast transactionId stream { id merchant { name } } } }',
      { startDate: from, endDate: through });
    bills = mapMonarchBills((rec.recurringTransactionItems ?? []) as never[]);
  } catch { bills = []; }
  const transactions = mapMonarchTransactions(results);
  return { transactions, bills, accounts: [...new Set(transactions.map((t) => t.account_label))] };
}

export type MonarchSyncOutcome = { status: 'ok'; inserted: number; updated: number; xpAwarded: number } | { status: 'error'; error: string };

export async function syncMonarchForUser(db: SupabaseClient, env: MonarchEnv, ownerId: string): Promise<MonarchSyncOutcome> {
  const fail = async (code: string): Promise<MonarchSyncOutcome> => {
    await db.rpc('record_monarch_sync_error', { p_error: code });
    return { status: 'error', error: code };
  };
  try {
    if (!env.key) return await fail('not_configured');
    const { data, error } = await db.rpc('monarch_connection');
    if (error) return await fail('import_failed');
    const row = data as { token?: string; fixture?: boolean } | null;
    if (!row?.token) return { status: 'error', error: 'not_connected' };
    if (row.fixture && !env.fixture) return await fail('sign_in_required');
    const token = decryptToken(env.key, ownerId, row.token, 'monarch');
    if (!token) return await fail('sign_in_required');
    const today = gameDayParts(new Date()).date;
    const window = monarchWindow(today);
    const pull = row.fixture ? syntheticMonarchPull(today) : await pullMonarchLive(token, window.from, window.through);
    if (pull.accounts.length === 0) return await fail('source_failed');
    const res = await db.rpc('ingest_monarch_sync', {
      p_request_id: randomUUID(), p_rows: pull.transactions, p_date_from: window.from, p_date_through: window.through,
      p_accounts: pull.accounts, p_bills: pull.bills, p_report: monarchReport(pull.transactions),
    });
    if (res.error) { console.error('monarch ingest failed', res.error.code ?? 'unknown'); return await fail('import_failed'); }
    const out = res.data as { ok?: boolean; error?: string; inserted?: number; updated?: number; xp_awarded?: number };
    if (!out?.ok) return { status: 'error', error: out?.error ?? 'import_failed' };
    return { status: 'ok', inserted: out.inserted ?? 0, updated: out.updated ?? 0, xpAwarded: out.xp_awarded ?? 0 };
  } catch (e) {
    return await fail(e instanceof MonarchError ? e.code : 'source_failed');
  }
}
