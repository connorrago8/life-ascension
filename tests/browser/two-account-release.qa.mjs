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
async function trial2(connor, izzy) {
  for (const [sender, recipient, name] of [[connor,izzy,'Izzy'],[izzy,connor,'Connor']]) {
    const senderXP = await xp(sender), recipientXP = await xp(recipient);
    const title = 'QA assignment for '+name+' '+Date.now();
    await sender.goto(new URL('/together',base).href);
    const disclosure = sender.getByText(new RegExp('^(Send|Assign).*'+name+'.*quest','i')).first();
    await disclosure.waitFor();
    await disclosure.click();
    await sender.getByLabel(/quest title|^title$/i).first().fill(title);
    await sender.getByRole('button',{name:/^(send|assign)( quest)?$/i}).first().click();
    await recipient.goto(new URL('/together',base).href);
    const queue = recipient.getByRole('region',{name:'Companion quests'});
    await queue.waitFor();
    const more = queue.getByRole('button',{name:/Show all .* quests/});
    if (await more.isVisible()) await more.click();
    const card = queue.locator('article').filter({has:recipient.getByRole('heading',{name:title,exact:true})});
    await card.waitFor();
    const accept = card.getByRole('button',{name:'Accept',exact:true});
    if (await accept.isVisible()) await accept.click();
    await card.getByRole('button',{name:'Complete',exact:true}).click();
    await recipient.getByRole('status').filter({hasText:/Completed/}).waitFor();
    for (const page of [sender,recipient]) {
      await page.reload();
      const region = page.getByRole('region',{name:'Companion quests'});
      const completed = region.getByText(/^Completed \(\d+\)$/);
      await completed.waitFor();
      await completed.click();
      await region.getByRole('heading',{name:title,exact:true}).waitFor();
    }
    assert.equal(await xp(sender),senderXP,'Sender XP must not change');
    assert.ok(await xp(recipient)>recipientXP,'Assignee XP must increase');
  }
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
  await trial2(pages.CONNOR,pages.IZZY);
  console.log('PASS trial 2: quest assigning both directions');
} catch {
  console.error('FAIL two-account login or persistence; inspect locally without exposing credentials.');
  process.exitCode = 1;
} finally {
  await Promise.all(contexts.map(ctx => ctx.close()));
  await browser.close();
}
