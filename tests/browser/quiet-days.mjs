import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';
import { chromium } from 'playwright';
import { gameDayParts, weekStart } from '../../lib/questStreak.ts';
import { shiftDate } from '../../lib/ascension/dates.ts';
import { quietDaysTestEnabled, QUIET_DAYS_TEST_ACCOUNT } from '../../lib/finance/quietDaysTest.ts';

assert(quietDaysTestEnabled(), 'Configure a disposable loopback TEST stack first');
const { NEXT_PUBLIC_SUPABASE_URL: url, NEXT_PUBLIC_SUPABASE_ANON_KEY: key, SUPABASE_SERVICE_ROLE_KEY: serviceKey } = process.env;
const client = (token) => createClient(url, token, { auth: { persistSession: false, autoRefreshToken: false } });
const admin = client(serviceKey);
const app = process.env.QUIET_DAYS_APP_URL ?? 'http://localhost:3000';
const host = new URL(app);
assert(['localhost', '127.0.0.1'].includes(host.hostname), 'Test only against the local app');
const endpoint = '/api/finance/treasury/quiet-days';

function data(result) {
  assert.ifError(result.error);
  return result.data;
}

async function createAccount(name) {
  const email = `${name}-${randomUUID()}@example.com`;
  const password = randomUUID();
  const { user } = data(await admin.auth.admin.createUser({ email, password, email_confirm: true }));
  const db = client(key);
  data(await db.auth.signInWithPassword({ email, password }));
  const appearance = data(await db.rpc('appearance_get'));
  data(await db.rpc('appearance_save', { p_appearance: appearance.appearance, p_expected_revision: appearance.revision }));
  return { id: user.id, email, password, db };
}

const connor = await createAccount('connor-test');
const izzy = await createAccount('izzy-test');
const start = shiftDate(weekStart(gameDayParts(new Date()).date), -7);
const eligibleFrom = shiftDate(start, -49);
const importId = randomUUID();
const fixture = Array.from({ length: 7 }, (_, offset) => ({
  date: shiftDate(start, offset), merchant: 'Synthetic cafe', category: 'Restaurants & Bars',
  account_label: QUIET_DAYS_TEST_ACCOUNT, amount: offset < 2 ? -25 : -60,
}));
data(await admin.from('companion_bonds').insert({
  inviter_id: connor.id, companion_id: izzy.id, status: 'active',
  token_hash: randomUUID(), expires_at: new Date(Date.now() + 86400000).toISOString(),
}));
data(await admin.from('treasury_quiet_days_test').insert({ owner_id: connor.id, eligible_from: eligibleFrom }));
// Seven simulated finalized weeks exercise promotion without generating historical XP.
data(await admin.from('treasury_quiet_days_weeks').insert(Array.from({ length: 7 }, (_, index) => ({
  owner_id: connor.id, start_date: shiftDate(eligibleFrom, index * 7), tier: 2, main: true, recovery: false, xp: 0,
}))));
const imported = data(await connor.db.rpc('import_finance_csv', { p_import_id: importId, p_rows: fixture }));
assert.equal(imported.inserted, 7);

const browser = await chromium.launch({
  ...(process.env.QUIET_DAYS_CHROMIUM ? { executablePath: process.env.QUIET_DAYS_CHROMIUM } : {}),
  args: ['--no-sandbox'],
});
let passed = false;
try {
  const guest = await browser.newContext();
  assert.equal((await guest.request.post(app + endpoint)).status(), 401);

  const open = async (account) => {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const page = await context.newPage();
    await page.goto(app + '/login');
    await page.locator('input[type=email]').fill(account.email);
    await page.locator('input[type=password]').fill(account.password);
    await page.getByRole('button', { name: /^sign in$/i }).click();
    await page.waitForURL((url) => url.pathname !== '/login');
    return { context, page };
  };

  const owner = await open(connor);
  const missing = await owner.context.request.post(app + endpoint);
  assert.equal(missing.status(), 200, await missing.text());
  assert.equal((await missing.json()).status, 'data_missing');
  data(await admin.from('finance_treasury_sync_coverage').insert({
    owner_id: connor.id, source_request_id: importId, date_from: start, date_through: shiftDate(start, 6),
    account_labels: [QUIET_DAYS_TEST_ACCOUNT],
  }));

  data(await admin.from('finance_transactions').update({ pending: true })
    .eq('owner_id', connor.id).eq('posted_on', start));
  const pending = await owner.context.request.post(app + endpoint);
  assert.equal(pending.status(), 200, await pending.text());
  assert.equal((await pending.json()).status, 'pending_verification');
  data(await admin.from('finance_transactions').update({ pending: false })
    .eq('owner_id', connor.id).eq('posted_on', start));

  const historical = await admin.rpc('finance_quiet_days_finish_test', {
    p_owner: connor.id, p_week: eligibleFrom, p_tier: 2, p_main: true, p_recovery: false, p_next_tier: 2,
  });
  assert.equal(historical.error?.code, '22023');
  const initial = await admin.from('xp_ledger').select('id').eq('owner_id', connor.id);
  assert.equal(data(initial).length, 0);

  // Race the normal board request against a retry, then reload in the same session.
  const [retry] = await Promise.all([
    owner.context.request.post(app + endpoint),
    owner.page.goto(app + '/quests'),
  ]);
  assert.equal(retry.status(), 200, await retry.text());
  const card = owner.page.getByTestId('quiet-days');
  await card.getByText('Verified complete · 15 XP · Tier 3 · Mastery 3').waitFor();
  await owner.page.reload();
  await card.getByText('Verified complete · 15 XP · Tier 3 · Mastery 3').waitFor();
  assert.deepEqual(data(await admin.from('xp_ledger').select('amount').eq('owner_id', connor.id)), [{ amount: 15 }]);
  assert.deepEqual(data(await admin.from('treasury_quiet_days_test').select('tier,mastery_tier').eq('owner_id', connor.id).single()),
    { tier: 3, mastery_tier: 3 });
  assert.equal(data(await connor.db.from('finance_transactions').select('id').eq('owner_id', connor.id)).length, 7);

  const companion = await open(izzy);
  assert.equal((await companion.context.request.post(app + endpoint, { data: { owner: connor.id } })).status(), 403);
  await companion.page.goto(app + '/quests');
  await companion.page.getByRole('heading', { name: 'Your board' }).waitFor();
  assert.equal(await companion.page.getByTestId('quiet-days').count(), 0);
  assert.deepEqual(data(await izzy.db.from('finance_transactions').select('id').eq('owner_id', connor.id)), []);
  const forged = await izzy.db.rpc('finance_quiet_days_finish_test', {
    p_owner: connor.id, p_week: start, p_tier: 3, p_main: true, p_recovery: false, p_next_tier: 4,
  });
  assert(forged.error, 'Authenticated browsers cannot invoke the privileged receipt RPC');
  passed = true;
  console.log('PASS: synthetic import, missing coverage, pending evidence, historical denial, automatic board completion, concurrent retry, 15 XP once, reload, mastery promotion, and companion isolation');
} finally {
  await browser.close();
  if (passed && process.env.QUIET_DAYS_KEEP_FIXTURE === '1') {
    console.log(JSON.stringify({ email: connor.email, password: connor.password }));
  } else {
    data(await admin.auth.admin.deleteUser(izzy.id));
    data(await admin.auth.admin.deleteUser(connor.id));
  }
}
