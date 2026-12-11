import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { chromium } from 'playwright';
import { localTest, responseFor, testProject, trials } from './two-account-trials.mjs';

const env = process.env;
const required = ['LA_BASE_URL', 'LA_CONNOR_EMAIL', 'LA_CONNOR_PASSWORD', 'LA_IZZY_EMAIL', 'LA_IZZY_PASSWORD'];
const fixtureNames = ['LA_FINANCE_FIXTURE', 'LA_HEALTH_FIXTURE', 'LA_SPECIALIST_FIXTURE'];
const results = trials.map(([name]) => ({ name, outcome: 'NOT RUN' }));
const contexts = [];
let browser;
let harnessFailed = false;

async function login(baseURL, email, password) {
  const context = await browser.newContext({
    baseURL,
    viewport: { width: 390, height: 844 },
    serviceWorkers: 'block',
  });
  contexts.push(context);
  context.setDefaultTimeout(15_000);
  await context.route('**/*', route => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.origin === testProject ||
        (url.origin === baseURL && !(url.pathname === '/login' && request.method() === 'POST'))) {
      return route.continue();
    }
    return route.abort();
  });

  const page = await context.newPage();
  await page.addLocatorHandler(page.locator('.companion-tutorial-card'), async (dialog) => {
    await dialog.getByRole('button', { name: 'Skip', exact: true }).click();
  });
  await page.addLocatorHandler(page.locator('.cosmetic-level-card'), async (dialog) => {
    await dialog.getByRole('button', { name: /^(Keep Going|Not now|Nice)$/i }).click();
  });
  await page.addLocatorHandler(page.locator('.rp-reveal-card'), async (dialog) => {
    await dialog.getByRole('button', { name: 'Nice', exact: true }).click();
  });
  // Vercel-protected previews need the share token once per context to set the bypass cookie.
  if (env.LA_VERCEL_SHARE) await page.goto('/?_vercel_share=' + encodeURIComponent(env.LA_VERCEL_SHARE));
  await page.goto('/login');
  assert.equal(new URL(page.url()).origin, baseURL);
  await page.getByLabel('Email', { exact: true }).fill(email);
  await page.getByLabel('Password', { exact: true }).fill(password);
  const [authentication] = await Promise.all([
    page.waitForResponse(response =>
      response.url().startsWith(testProject + '/auth/v1/token?') &&
      response.request().method() === 'POST',
    ),
    page.getByRole('button', { name: 'Sign in', exact: true }).click(),
  ]);
  assert.ok(authentication.ok(), 'TEST sign-in failed');
  const { user } = await authentication.json();
  assert.ok(user?.id, 'TEST sign-in did not identify a user');
  await page.waitForURL(url => url.origin === baseURL && !url.pathname.startsWith('/login'));
  return { page, userId: user.id };
}

async function verifyBond(page, userId, partnerId, role) {
  const [state] = await Promise.all([
    responseFor(page, 'rpc/companion_state'),
    page.goto('/together'),
  ]);
  assert.equal(state.userId === userId, true, 'Wrong signed-in account');
  assert.equal(state.bond?.status, 'active', 'Active TEST bond required');
  assert.equal(state.bond?.role, role, 'Wrong TEST bond role');
  assert.equal(state.bond?.partnerId === partnerId, true, 'The two TEST accounts are not bonded to each other');
  await page.getByRole('region', { name: 'Companion quests' }).waitFor();
}

let selected = trials.map((_, index) => index + 1);
const missing = required.filter(key => !env[key]);
let preflight = 'Check immutable TEST preview URL and disposable account acknowledgement.';
try {
  if (env.LA_TRIALS !== undefined) {
    preflight = 'LA_TRIALS must be a comma-separated list of trial numbers from 1 to ' + trials.length + '.';
    const choices = env.LA_TRIALS.split(',').map(part => part.trim());
    assert.ok(choices.every(part => /^[1-9]$/.test(part) && Number(part) <= trials.length));
    selected = choices.map(Number);
  }
  preflight = 'Check immutable TEST preview URL and disposable account acknowledgement.';
  if (missing.length) {
    preflight = 'Missing ' + missing.join(', ') + '.';
    throw new Error('Missing TEST configuration');
  }
  const base = new URL(env.LA_BASE_URL);
  if (!localTest) {
    assert.equal(base.protocol, 'https:');
    assert.match(base.hostname, /^life-ascension-[a-z0-9]+(?:-[a-z0-9]+)+\.vercel\.app$/);
    assert.ok(!base.username && !base.password && !base.port && base.pathname === '/' && !base.search && !base.hash);
  }
  assert.equal(env.LA_DISPOSABLE_TEST_ACCOUNTS, 'yes');
  assert.notEqual(env.LA_CONNOR_EMAIL.trim().toLowerCase(), env.LA_IZZY_EMAIL.trim().toLowerCase());

  preflight = 'Launch Chromium and sign in to both disposable TEST accounts.';
  browser = await chromium.launch({
    headless: true,
    ...(localTest ? { args: ['--no-sandbox'] } : {}),
    ...(env.CHROMIUM_PATH ? { executablePath: env.CHROMIUM_PATH } : {}),
  });
  const connor = await login(base.origin, env.LA_CONNOR_EMAIL, env.LA_CONNOR_PASSWORD);
  const izzy = await login(base.origin, env.LA_IZZY_EMAIL, env.LA_IZZY_PASSWORD);
  assert.notEqual(connor.userId, izzy.userId);
  preflight = 'Verify that the two TEST identities are bonded to each other.';
  await verifyBond(connor.page, connor.userId, izzy.userId, 'inviter');
  await verifyBond(izzy.page, izzy.userId, connor.userId, 'companion');

  const input = {
    connor: connor.page,
    izzy: izzy.page,
    tag: randomBytes(5).toString('hex'),
    fixtures: { shared: env.LA_SHARED_HEART_QUEST, finance: env.LA_FINANCE_FIXTURE, health: env.LA_HEALTH_FIXTURE, specialist: env.LA_SPECIALIST_FIXTURE },
  };
  for (const [index, [, run]] of trials.entries()) {
    if (!selected.includes(index + 1)) {
      results[index].detail = 'Excluded by LA_TRIALS.';
      continue;
    }
    if (index === 7 && fixtureNames.some(key => !env[key])) {
      results[index].detail = 'Set ' + fixtureNames.filter(key => !env[key]).join(', ') + '.';
      continue;
    }
    try {
      const pending = await run(input);
      if (pending) results[index].detail = pending;
      else results[index].outcome = 'PASS';
    } catch (error) {
      // Playwright messages and assertion diffs can contain fixture text or credentials.
      // File and line are enough to locate the failing assertion without printing either.
      const location = /two-account-trials\.mjs:\d+:\d+/.exec(error?.stack ?? '')?.[0];
      results[index].outcome = 'FAIL';
      results[index].detail = location ? 'See ' + location + '.' : 'Browser action or assertion failed.';
      // Opt-in diagnostics for operator runs against disposable TEST accounts only.
      if (env.LA_DEBUG_DIR) {
        console.error(`--- Trial ${index + 1} diagnostics ---\n` + String(error?.message ?? error).split('\n').slice(0, 14).join('\n'));
        for (const [who, page] of [['connor', input.connor], ['izzy', input.izzy]]) {
          await page.screenshot({ path: `${env.LA_DEBUG_DIR}/trial${index + 1}-${who}.png`, fullPage: true }).catch(() => {});
        }
      }
    }
  }
} catch {
  harnessFailed = true;
  console.error('TEST preflight blocked. ' + preflight);
} finally {
  if (browser) {
    const cleanup = await Promise.allSettled(contexts.map(context => context.close()));
    harnessFailed ||= cleanup.some(result => result.status === 'rejected');
    await browser.close();
  }
  for (const [index, { outcome, name, detail }] of results.entries()) {
    console.log(`${outcome} Trial ${index + 1} — ${name}${detail ? ' · ' + detail : ''}`);
  }
  process.exitCode = results.some(result => result.outcome === 'FAIL') ? 1 :
    harnessFailed || results.some((result, index) => selected.includes(index + 1) && result.outcome === 'NOT RUN') ? 2 : 0;
}
