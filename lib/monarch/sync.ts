// Monarch direct sync: pure mapping + synthetic TEST fixture. No network here.

export const MONARCH_SYNC_DAYS = 70;
export const MONARCH_AUTO_SYNC_AFTER_MS = 6 * 60 * 60 * 1000;

export type MonarchTxn = { id: string; date: string; merchant: string; category: string; account_label: string; amount: number; pending?: boolean };
export type MonarchBill = { id: string; label: string; match: string; due_on: string; minimum: number | null; paid_on: string | null };
export type MonarchPull = { transactions: MonarchTxn[]; bills: MonarchBill[]; accounts: string[] };

export type MonarchErrorCode = 'not_configured' | 'sign_in_required' | 'source_failed' | 'import_failed' | 'connector_disabled' | 'forbidden';
export class MonarchError extends Error {
  readonly code: MonarchErrorCode;
  constructor(code: MonarchErrorCode) { super(code); this.code = code; }
}

export function addDays(day: string, n: number): string {
  const d = new Date(day + 'T12:00:00Z');
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** Sync window ending on the Chicago game day (5 AM boundary). */
export function monarchWindow(today: string, days = MONARCH_SYNC_DAYS): { from: string; through: string } {
  return { from: addDays(today, -days), through: today };
}

/** Synthetic Monarch data for TEST only. Generic labels, small round amounts, no real data. */
export function syntheticMonarchPull(today: string): MonarchPull {
  const acct = 'Synthetic TEST Account';
  const t = (id: string, back: number, merchant: string, category: string, amount: number, pending = false): MonarchTxn =>
    ({ id: 'syn-monarch-' + id + '-' + addDays(today, -back), date: addDays(today, -back), merchant, category, account_label: acct, amount, pending });
  return {
    accounts: [acct],
    transactions: [
      t('grocer', 1, 'Synthetic Grocer', 'Groceries', -20),
      t('cafe', 2, 'Synthetic Cafe', 'Restaurants & Bars', -8.5),
      t('stream', 65, 'Synthetic Stream Plus', 'Entertainment', -9.99),
      t('stream', 35, 'Synthetic Stream Plus', 'Entertainment', -9.99),
      t('stream', 5, 'Synthetic Stream Plus', 'Entertainment', -9.99),
      t('cardpay', 6, 'Synthetic Card Payment', 'Credit Card Payment', -40),
      t('pay', 9, 'Synthetic Payroll', 'Paycheck', 100),
      t('pending', 0, 'Synthetic Corner Shop', 'Shopping', -3, true),
    ],
    bills: [{ id: 'syn-bill-card', label: 'Synthetic Card', match: 'Synthetic Card', due_on: addDays(today, -4), minimum: 25, paid_on: null }],
  };
}

/** Totals for the private sync report (stored owner-only, never logged). */
export function monarchReport(rows: readonly MonarchTxn[]) {
  let spending = 0, cardPayments = 0, transfers = 0;
  for (const r of rows) {
    if (r.pending || r.amount >= 0) continue;
    const cents = Math.round(-r.amount * 100);
    if (/credit card payment|card payment/i.test(r.category)) cardPayments += cents;
    else if (/^transfer/i.test(r.category)) transfers += cents;
    else spending += cents;
  }
  return { spending: spending / 100, cardPayments: cardPayments / 100, transfersOut: transfers / 100 };
}

type GqlTxn = { id?: unknown; amount?: unknown; pending?: unknown; date?: unknown; merchant?: { name?: unknown } | null; plaidName?: unknown; category?: { name?: unknown } | null; account?: { displayName?: unknown } | null };
type GqlRecurring = { date?: unknown; amount?: unknown; isPast?: unknown; transactionId?: unknown; stream?: { id?: unknown; merchant?: { name?: unknown } | null } | null };

const str = (v: unknown) => (typeof v === 'string' ? v.trim() : '');

export function mapMonarchTransactions(rows: readonly GqlTxn[]): MonarchTxn[] {
  return rows.flatMap((r) => {
    const id = str(r.id), date = str(r.date), amount = typeof r.amount === 'number' ? r.amount : Number(r.amount);
    if (!id || !/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(amount)) return [];
    return [{ id, date, amount, pending: r.pending === true,
      merchant: str(r.merchant?.name) || str(r.plaidName) || 'Unknown',
      category: str(r.category?.name) || 'Uncategorized',
      account_label: str(r.account?.displayName) || 'Monarch account' }];
  });
}

export function mapMonarchBills(rows: readonly GqlRecurring[]): MonarchBill[] {
  return rows.flatMap((r) => {
    const id = str(r.stream?.id), due = str(r.date), label = str(r.stream?.merchant?.name);
    const amount = typeof r.amount === 'number' ? r.amount : Number(r.amount);
    if (!id || !label || !/^\d{4}-\d{2}-\d{2}$/.test(due) || !(amount < 0)) return [];
    return [{ id, label, match: label, due_on: due, minimum: Math.round(-amount * 100) / 100,
      paid_on: r.isPast === true && str(r.transactionId) ? due : null }];
  });
}
