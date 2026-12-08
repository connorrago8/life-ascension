import assert from 'node:assert/strict';
import { chromium } from 'playwright';

const required = ['LA_BASE_URL','LA_CONNOR_EMAIL','LA_CONNOR_PASSWORD','LA_IZZY_EMAIL','LA_IZZY_PASSWORD'];
const missing = required.filter(key => !process.env[key]);
if (missing.length) {
  console.error('Missing required environment variables: ' + missing.join(', '));
  process.exit(2);
}
const base = new URL(process.env.LA_BASE_URL);
assert.equal(base.protocol, 'https:', 'Use an HTTPS TEST preview');
assert.match(base.hostname, /^life-ascension-.+\.vercel\.app$/, 'Use a dedicated TEST preview, never production');
const browser = await chromium.launch({headless:true});
const contexts = [];
async function login(ctx, email, pw) {
  const page = await ctx.newPage();
  await page.goto(new URL('/login', base).href);
  await page.getByRole('textbox', {name:/email/i}).fill(email);
  await page.getByLabel(/password/i).fill(pw);
  await page.getByRole('button', {name:/sign in|log in/i}).click();
  await page.waitForURL(url => url.origin === base.origin && !url.pathname.startsWith('/login'));
  await page.getByRole('link', {name:'Home',exact:true}).first().waitFor();
  return page;
}
async function reloadAndExpect(page, locator) {
  await page.reload();
  await locator.waitFor({state:'visible'});
  assert.equal(await locator.isVisible(), true);
}
async function xp(page) {
  await page.goto(new URL('/',base).href);
  const label = page.getByText(/\b\d[\d,]*\s*(?:lifetime|total)\s*XP\b|\b(?:lifetime|total)\s*XP\s*[:·]?\s*\d/i).first();
  await label.waitFor();
  const value = (await label.innerText()).match(/\d[\d,]*/);
  assert.ok(value, 'Lifetime XP must be visible');
  return Number(value[0].replaceAll(',',''));
}
async function trial1(connor, izzy) {
  const before = await xp(connor), partnerBefore = await xp(izzy);
  await connor.goto(new URL('/together',base).href);
  const queue = connor.getByRole('region',{name:'Companion quests'});
  await queue.waitFor();
  const more = queue.getByRole('button',{name:/Show all .* quests/});
  if (await more.isVisible()) await more.click();
  const card = queue.locator('article').filter({has:connor.getByRole('button',{name:'Complete',exact:true})}).first();
  await card.waitFor();
  const title = await card.getByRole('heading').innerText();
  await card.getByRole('button',{name:'Complete',exact:true}).click();
  await connor.getByRole('status').filter({hasText:/Completed/}).waitFor();
  await connor.reload();
  const completed = queue.getByText(/^Completed \(\d+\)$/);
  await completed.waitFor();
  await completed.click();
  await queue.getByRole('heading',{name:title,exact:true}).waitFor();
  assert.ok(await xp(connor)>before,'Connor lifetime XP must increase');
  await izzy.reload();
  assert.equal(await xp(izzy),partnerBefore,'Izzy XP must remain unchanged');
}
const pages = {};
try {
  for (const hero of ['CONNOR','IZZY']) {
    const ctx = await browser.newContext({viewport:{width:390,height:844}});
    contexts.push(ctx);
    const page = await login(ctx, process.env['LA_'+hero+'_EMAIL'], process.env['LA_'+hero+'_PASSWORD']);
    pages[hero] = page;
    await reloadAndExpect(page, page.getByRole('link',{name:'Home',exact:true}).first());
    console.log('PASS login and authenticated Home navigation: '+hero);
  }
  await trial1(pages.CONNOR,pages.IZZY);
  console.log('PASS trial 1: individual XP isolation');
} catch {
  console.error('FAIL two-account login or persistence; inspect locally without exposing credentials.');
  process.exitCode = 1;
} finally {
  await Promise.all(contexts.map(ctx => ctx.close()));
  await browser.close();
}
