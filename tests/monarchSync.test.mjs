import assert from 'node:assert/strict';
import test from 'node:test';
import { build } from 'esbuild';
import { handleMonarchImport } from '../lib/finance/monarchImport.ts';

const bundle = await build({ entryPoints: ['lib/finance/monarchSync.ts'], bundle: true,
  platform: 'node', format: 'esm', write: false });
const { syncMonarch, MonarchSignInRequired } = await import(
  'data:text/javascript;base64,' + Buffer.from(bundle.outputFiles[0].text).toString('base64')
);
const row = (id, category, amount, pending = false) => ({
  id, date: '2026-12-08', merchant: 'Synthetic merchant',
  category, accountLabel: 'Synthetic account', amount, pending,
});

test('maps the sender payload through the import parser and preserves stable Monarch IDs', async () => {
  const received = new Map();
  const submit = async body => {
    const response = await handleMonarchImport(new Request('https://example.invalid/import', {
      method: 'POST', headers: { Authorization: 'Bearer la_fin_' + 'a'.repeat(64) },
      body: JSON.stringify(body),
    }), { async importRows(_token, { request_id, source, transactions }) {
      assert.equal(source, 'monarch_mcp');
      const [transaction] = transactions;
      const old = received.get(transaction.id);
      received.set(transaction.id, transaction);
      assert.equal(transaction.account_label, 'Synthetic account');
      return { ok: true, result: { ok: true, replayed: false, request_id,
        inserted: old ? 0 : 1, updated: old && old.pending !== transaction.pending ? 1 : 0,
        unchanged: old && old.pending === transaction.pending ? 1 : 0, verification: {} } };
    } });
    assert.equal(response.status, 200);
    return response.json();
  };
  const run = pending => syncMonarch({ async pull() {
    return { transactions: [row('one', 'Groceries', -12.34, pending)] };
  } }, submit);
  assert.equal((await run(true)).inserted, 1);
  assert.equal((await run(true)).inserted, 0);
  assert.equal((await run(false)).updated, 1);
  assert.equal(received.size, 1);
  assert.equal(received.get('one').pending, false);
});

test('reports posted spending, transfers, payments and sportsbook flows separately', async () => {
  const transactions = [
    row('1', 'Groceries', -12.34), row('2', 'Transfer', -25), row('3', 'Transfer', 25),
    row('4', 'Credit Card Payment', -30), row('5', 'Credit Card Payment', 30),
    row('6', 'Sportsbook', -10), row('7', 'Sportsbook', 3),
    row('8', 'Groceries', -20, true),
  ];
  const run = debtBalances => syncMonarch({ async pull() { return { transactions, debtBalances }; } },
    async () => ({ inserted: 8, updated: 0 }));
  assert.deepEqual((await run()).report, {
    spending: 12.34, transfersOut: 25, transfersIn: 25, cardPayments: 30,
    sportsbookDeposits: 10, sportsbookWithdrawals: 3, debtChange: null,
  });
  assert.equal((await run([{ current: 70, previous: 100 }])).report.debtChange, -30);
});

test('source and import failures return private status codes without raw messages', async () => {
  const mustNotSubmit = () => assert.fail('Failed pull must not submit');
  assert.deepEqual(await syncMonarch({
    async pull() { throw new MonarchSignInRequired('private'); },
  }, mustNotSubmit), { status: 'sign_in_required' });
  assert.deepEqual(await syncMonarch({
    async pull() { throw new Error('private'); },
  }, mustNotSubmit), { status: 'source_failed' });
  assert.deepEqual(await syncMonarch({
    async pull() { return { transactions: [] }; },
  }, () => { throw new Error('private'); }), { status: 'import_failed' });
});
