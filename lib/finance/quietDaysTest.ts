import { playtestSupabaseRef } from '../playtestDeployment.mjs';
import { shiftDate } from '../ascension/dates.ts';

export const QUIET_DAYS_TEST_KEY = 'quiet_days_weekly_test';
export const QUIET_DAYS_TEST_ACCOUNT = 'Synthetic Quiet Days';
const FLEX_CATEGORIES = new Set(['restaurants & bars', 'shopping', 'entertainment', 'travel', 'cash & atm', 'rideshare']);

export function quietDaysTestEnabled(env: NodeJS.ProcessEnv = process.env): boolean {
  return env.QUIET_DAYS_SYNTHETIC_TEST === '1'
    && !env.VERCEL && !env.VERCEL_ENV
    && /^http:\/\/(127\.0\.0\.1|localhost):\d+$/.test(env.NEXT_PUBLIC_SUPABASE_URL ?? '')
    && !!env.SUPABASE_SERVICE_ROLE_KEY;
}

export function quietDaysHostedTestEnabled(env: NodeJS.ProcessEnv = process.env): boolean {
  const ref = playtestSupabaseRef(env);
  return !!ref && env.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/$/, '') === `https://${ref}.supabase.co`
    && /^[a-f0-9]{64}$/.test(env.QUIET_DAYS_PLAYTEST_WRITER ?? '');
}

export function quietDaysEvidence(start: string, transactions: {
  posted_on: string; amount: number; category: string; pending: boolean;
}[]) {
  return Array.from({ length: 7 }, (_, index) => {
    const date = shiftDate(start, index);
    const rows = transactions.filter((row) => row.posted_on === date);
    const complete = rows.every((row) => !row.pending && !/^(unknown|uncategorized)?$/i.test(row.category.trim())
      && Number.isSafeInteger(Math.round(row.amount * 100)));
    const net = rows.reduce((cents, row) => FLEX_CATEGORIES.has(row.category.trim().toLowerCase())
      ? cents - Math.round(row.amount * 100) : cents, 0);
    return { date, complete, flexCents: Math.max(0, net) };
  });
}
