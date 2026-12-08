import { randomUUID } from 'node:crypto';
import { FINANCE_IMPORT_SOURCE, parseMonarchImport, type ImportResult, type MonarchImportBody } from './monarchImport';

export interface MonarchClient {
  pull(): Promise<{
    transactions: readonly {
      id: string; date: string; merchant: string; category: string;
      accountLabel: string; amount: number; pending?: boolean;
    }[];
    debtBalances?: readonly { current: number; previous: number }[];
  }>;
}

export class MonarchSignInRequired extends Error {}

export type SyncReport = {
  spending: number;
  transfersOut: number;
  transfersIn: number;
  cardPayments: number;
  sportsbookDeposits: number;
  sportsbookWithdrawals: number;
  debtChange: number | null;
};

export type SyncOutcome =
  | { status: 'success'; inserted: number; updated: number; report: SyncReport }
  | { status: 'sign_in_required' | 'source_failed' | 'import_failed' };

export async function syncMonarch(
  client: MonarchClient,
  submit: (body: MonarchImportBody) => Promise<ImportResult>,
): Promise<SyncOutcome> {
  let batch: Awaited<ReturnType<MonarchClient['pull']>>;
  try {
    batch = await client.pull();
  } catch (error) {
    return { status: error instanceof MonarchSignInRequired ? 'sign_in_required' : 'source_failed' };
  }
  const payload = parseMonarchImport({
    request_id: randomUUID(),
    source: FINANCE_IMPORT_SOURCE,
    transactions: batch.transactions.map(row => ({
      id: row.id, date: row.date, merchant: row.merchant, category: row.category,
      account_label: row.accountLabel, amount: row.amount, pending: row.pending,
    })),
  });
  if (!payload.ok) return { status: 'source_failed' };
  try {
    const result = await submit(payload.value);
    return {
      status: 'success', inserted: result.inserted, updated: result.updated,
      report: summarizeMonarch(payload.value.transactions, batch.debtBalances),
    };
  } catch {
    return { status: 'import_failed' };
  }
}

export function summarizeMonarch(
  rows: MonarchImportBody['transactions'],
  balances?: Awaited<ReturnType<MonarchClient['pull']>>['debtBalances'],
): SyncReport {
  const report: SyncReport = {
    spending: 0, transfersOut: 0, transfersIn: 0, cardPayments: 0,
    sportsbookDeposits: 0, sportsbookWithdrawals: 0, debtChange: null,
  };
  for (const row of rows) {
    if (row.pending) continue;
    const amount = Math.round(row.amount * 100);
    const category = row.category.trim().toLowerCase();
    if (/^(sportsbook|sports betting|gambling)(?: deposit| withdrawal)?$/.test(category)) {
      if (amount < 0) report.sportsbookDeposits -= amount;
      else report.sportsbookWithdrawals += amount;
    } else if (/^(credit card payment|card payment)s?$/.test(category)) {
      if (amount < 0) report.cardPayments -= amount;
    } else if (/^(transfer|transfers|internal transfer)$/.test(category)) {
      if (amount < 0) report.transfersOut -= amount;
      else report.transfersIn += amount;
    } else if (amount < 0) {
      report.spending -= amount;
    }
  }
  const hasBalances = balances?.length && balances.every(row =>
    Number.isFinite(row.current) && row.current >= 0 && Number.isFinite(row.previous) && row.previous >= 0,
  );
  return {
    spending: report.spending / 100,
    transfersOut: report.transfersOut / 100,
    transfersIn: report.transfersIn / 100,
    cardPayments: report.cardPayments / 100,
    sportsbookDeposits: report.sportsbookDeposits / 100,
    sportsbookWithdrawals: report.sportsbookWithdrawals / 100,
    debtChange: hasBalances ? balances.reduce((sum, row) =>
      sum + Math.round(row.current * 100) - Math.round(row.previous * 100), 0) / 100 : null,
  };
}
