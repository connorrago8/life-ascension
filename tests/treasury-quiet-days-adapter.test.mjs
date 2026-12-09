import test from 'node:test';
import assert from 'node:assert/strict';
import { quietDaysEvidence, quietDaysTestEnabled } from '../lib/finance/quietDaysTest.ts';

test('builds complete date windows, excludes groceries, and nets refunds in cents', () => {
  const row = (category, amount) => ({ posted_on: '2026-12-07', category, amount, pending: false });
  const days = quietDaysEvidence('2026-12-07', [
    row(' Groceries ', -200), row(' Restaurants & Bars ', -30.01), row('restaurants & bars', 5.01),
  ]);
  assert.equal(days.length, 7);
  assert.deepEqual(days[0], { date: '2026-12-07', complete: true, flexCents: 2500 });
  assert.deepEqual(days[6], { date: '2026-12-13', complete: true, flexCents: 0 });
});

test('pending or uncategorized rows withhold decision for the affected day', () => {
  const days = quietDaysEvidence('2026-12-07', [
    { posted_on: '2026-12-08', category: 'Uncategorized', amount: -25, pending: false },
    { posted_on: '2026-12-09', category: 'Shopping', amount: -8, pending: true },
  ]);
  assert.deepEqual(days.map((day) => day.complete), [true, false, false, true, true, true, true]);
});

test('the synthetic route requires explicit opt-in, local database and an unhosted runtime', () => {
  const env = {
    QUIET_DAYS_SYNTHETIC_TEST: '1', NEXT_PUBLIC_SUPABASE_URL: 'http://127.0.0.1:54321',
    SUPABASE_SERVICE_ROLE_KEY: 'fixture',
  };
  assert.equal(quietDaysTestEnabled(env), true);
  for (const override of [
    { VERCEL: '1' }, { VERCEL_ENV: 'production' }, { VERCEL_ENV: 'preview' },
    { NEXT_PUBLIC_SUPABASE_URL: 'https://example.test' }, { QUIET_DAYS_SYNTHETIC_TEST: '0' },
    { SUPABASE_SERVICE_ROLE_KEY: '' },
  ]) assert.equal(quietDaysTestEnabled({ ...env, ...override }), false);
});
