import { isQualifyingIssuerPayment } from '../finance/intelligence.ts';

export type MoneyRow = {
  date: string;
  category: string;
  amount: number;
  pending?: boolean;
};

export type CheckState = 'matched' | 'needs_review' | 'unchanged' | 'waiting' | 'unknown';

export function isPostedPayment(row: MoneyRow & { merchant?: string; account?: string; issuer?: string; minimum?: number }): boolean {
  if (row.pending || !row.account || !row.issuer || row.minimum == null) return false;
  return isQualifyingIssuerPayment({
    fingerprint: 'row',
    date: row.date,
    category: row.category,
    merchant: row.merchant ?? '',
    account: row.account,
    amount: row.amount,
    pending: row.pending,
  }, [{
    id: 'card',
    issuer: row.issuer,
    balance: null,
    apr: 1,
    minimum: row.minimum,
    dueDay: 1,
    dueVerified: true,
  }]);
}

export function isSpend(row: MoneyRow): boolean {
  if (row.pending) return false;
  if (/transfer|credit card payment|loan repayment|student loan|^rent$/i.test(row.category)) return false;
  if (/gambling deposit/i.test(row.category)) return row.amount < 0;
  return row.amount < 0 && !/paycheck|income|interest/i.test(row.category);
}

export function paymentPostedState(rows: readonly MoneyRow[], weekStart: string, weekEnd: string): CheckState {
  const window = rows.filter((row) => row.date >= weekStart && row.date <= weekEnd);
  if (window.some(isPostedPayment)) return 'matched';
  if (window.length > 0) return 'needs_review';
  return 'unknown';
}

export function noSpendState(rows: readonly MoneyRow[], day: string): CheckState {
  const posted = rows.filter((row) => row.date === day && !row.pending);
  if (posted.length === 0) return 'unknown';
  if (posted.some(isSpend)) return 'needs_review';
  return 'matched';
}

export function weekSpendingState(rows: readonly MoneyRow[], weekStart: string, weekEnd: string, viewed: boolean): CheckState {
  const posted = rows.some((row) => !row.pending && row.date >= weekStart && row.date <= weekEnd);
  if (!posted) return 'unknown';
  if (!viewed) return 'waiting';
  return 'matched';
}

export type NoSpendClaim = { gameDay: string; requestId: string };

/**
 * Manual no-spend add. Only the current game day is eligible, same as the
 * auto check. The same day or the same request id pays 0. Later auto sync
 * sees the stored day and also pays 0.
 */
export function claimNoSpendDay(
  rows: readonly NoSpendClaim[],
  gameDay: string,
  today: string,
  requestId: string,
): { already: boolean; xpAwarded: number; reason?: string } {
  if (gameDay !== today) return { already: false, xpAwarded: 0, reason: 'Choose an eligible no-spend day' };
  if (rows.some((row) => row.gameDay === gameDay || row.requestId === requestId)) {
    return { already: true, xpAwarded: 0 };
  }
  return { already: false, xpAwarded: 10 };
}

/** A match pays through the existing completion path once. A second match pays 0. */
export function xpOnce(alreadyComplete: boolean, matched: boolean): { pay: boolean; xp: number } {
  if (!matched || alreadyComplete) return { pay: false, xp: 0 };
  return { pay: true, xp: 10 };
}
