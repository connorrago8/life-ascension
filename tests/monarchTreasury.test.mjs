import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { addDays, mapMonarchBills, mapMonarchTransactions, monarchReport, monarchWindow, syntheticMonarchPull } from '../lib/monarch/sync.ts';
import { decryptToken, encryptToken } from '../lib/oura/tokenCrypto.ts';

const read = (path) => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
const KEY = Buffer.alloc(32, 9);

test('synthetic Monarch fixture is clearly synthetic and relative to the game day', () => {
  const pull = syntheticMonarchPull('2026-12-11');
  assert.ok(pull.transactions.every((t) => t.merchant.startsWith('Synthetic') && t.account_label.startsWith('Synthetic')));
  assert.ok(pull.bills.every((b) => b.label.startsWith('Synthetic')));
  assert.equal(pull.bills[0].due_on, '2026-12-07');
  assert.deepEqual(monarchWindow('2026-12-11', 70), { from: '2026-10-02', through: '2026-12-11' });
  assert.equal(addDays('2026-12-31', 1), '2027-01-01');
});

test('report skips pending and splits card payments', () => {
  const r = monarchReport(syntheticMonarchPull('2026-12-11').transactions);
  assert.equal(r.cardPayments, 40);
  assert.equal(r.spending, 20 + 8.5 + 9.99 * 3);
});

test('maps Monarch GraphQL rows and drops malformed ones', () => {
  const rows = mapMonarchTransactions([
    { id: 'a', amount: -5, date: '2026-12-01', merchant: { name: 'Synthetic A' }, category: { name: 'Shopping' }, account: { displayName: 'Synthetic Acct' } },
    { id: '', amount: -5, date: '2026-12-01' },
    { id: 'b', amount: 'x', date: '2026-12-01' },
  ]);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].category, 'Shopping');
  const bills = mapMonarchBills([
    { date: '2026-12-05', amount: -30, isPast: true, transactionId: 't1', stream: { id: 's1', merchant: { name: 'Synthetic Bill' } } },
    { date: '2026-12-05', amount: 30, stream: { id: 's2', merchant: { name: 'Synthetic Income' } } },
  ]);
  assert.deepEqual(bills, [{ id: 's1', label: 'Synthetic Bill', match: 'Synthetic Bill', due_on: '2026-12-05', minimum: 30, paid_on: '2026-12-05' }]);
});

test('Monarch token ciphertext is purpose- and owner-bound', () => {
  const sealed = encryptToken(KEY, 'owner-1', 'secret-token', 'monarch');
  assert.equal(decryptToken(KEY, 'owner-1', sealed, 'monarch'), 'secret-token');
  assert.equal(decryptToken(KEY, 'owner-1', sealed), null);
  assert.equal(decryptToken(KEY, 'owner-2', sealed, 'monarch'), null);
});

test('migration keeps money quests owner-only, idempotent and mode-gated', () => {
  const sql = read('supabase/migrations/202612110040_monarch_treasury_quests.sql');
  assert.match(sql, /private\.finance_treasury_record_result\(v_owner, 'quiet_days'/);
  assert.match(sql, /private\.finance_treasury_record_result\(v_owner, 'payment_guardian'/);
  assert.match(sql, /private\.finance_treasury_record_result\(v_owner, 'subscription_hunter'/);
  assert.match(sql, /if v_mode = 'disabled' then/);
  assert.equal((sql.match(/finance_caller_is_companion\(\)/g) ?? []).length >= 7, true);
  assert.doesNotMatch(sql, /grant execute[^;]*to anon/);
  assert.ok(read('supabase/rollbacks/202612110040_monarch_treasury_quests_down.sql').includes('drop table if exists private.monarch_connections'));
});

test('connect route returns 403 (not 500) for a companion or a refused save', () => {
  const route = read('app/api/connectors/monarch/connect/route.ts');
  assert.match(route, /finance_caller_is_companion/);
  assert.match(route, /error: 'forbidden' \}, 403\)/);
  assert.match(read('lib/monarch/server.ts'), /error\.code === '42501' \? 'forbidden'/);
  assert.doesNotMatch(route, /import_failed' \}, 403/);
});

test('fixture mode needs the TEST project and is off on Production', async () => {
  const { readMonarchEnv } = await import('../lib/monarch/server.ts').catch(() => ({ readMonarchEnv: null }));
  if (!readMonarchEnv) return; // server module imports Next-only paths in some runners
  const key = Buffer.alloc(32, 1).toString('base64');
  assert.equal(readMonarchEnv({ MONARCH_TEST_FIXTURE: '1', MONARCH_TOKEN_ENCRYPTION_KEY: key, NEXT_PUBLIC_SUPABASE_URL: 'https://njqwwimzrsunheehnnnt.supabase.co' }).fixture, true);
  assert.equal(readMonarchEnv({ MONARCH_TEST_FIXTURE: '1', VERCEL_ENV: 'production', NEXT_PUBLIC_SUPABASE_URL: 'https://njqwwimzrsunheehnnnt.supabase.co' }).fixture, false);
  assert.equal(readMonarchEnv({ MONARCH_TEST_FIXTURE: '1', NEXT_PUBLIC_SUPABASE_URL: 'https://ugcvhmrriazbbymjxvch.supabase.co' }).fixture, false);
});
