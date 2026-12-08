import assert from 'node:assert/strict';

export const testProject = 'https://njqwwimzrsunheehnnnt.supabase.co';

export function responseFor(page, endpoint, method = 'POST') {
  return page.waitForResponse(response =>
    response.url().startsWith(testProject + '/rest/v1/' + endpoint) &&
    new URL(response.url()).pathname === '/rest/v1/' + endpoint &&
    response.request().method() === method,
  ).then(async response => {
    assert.ok(response.ok(), 'Unexpected TEST response for ' + endpoint);
    return response.json();
  });
}

async function read(page, path, endpoint, method) {
  const [data] = await Promise.all([responseFor(page, endpoint, method), page.goto(path)]);
  return data;
}

function button(page, name) {
  return page.getByRole('button', { name, exact: true });
}

function status(page, message) {
  return page.getByRole('status').filter({ hasText: message }).waitFor();
}

async function hub(page, tab) {
  await page.goto('/together');
  if (tab) await page.getByRole('navigation', { name: 'Together sections' }).getByRole('button', { name: tab, exact: true }).click();
}

async function queue(page) {
  await hub(page);
  const region = page.getByRole('region', { name: 'Companion quests' });
  await region.waitFor();
  const more = region.getByRole('button', { name: /^Show all .* quests$/ });
  if (await more.isVisible()) await more.click();
  return region;
}

function assignment(region, title) {
  return region.getByRole('article').filter({ has: region.page().getByRole('heading', { name: title, exact: true }) });
}

async function completed(page, title) {
  const region = await queue(page);
  await region.getByText(/^Completed \(\d+\)$/).click();
  return assignment(region, title);
}

async function send(sender, partner, title) {
  await queue(sender);
  await sender.locator('summary').filter({ hasText: new RegExp('^Send ' + partner + ' a quest$') }).click();
  await sender.getByLabel('Title', { exact: true }).fill(title);
  await button(sender, 'Send quest').click();
  await status(sender, /Quest sent\./);
}

async function finish(page, title) {
  const card = assignment(await queue(page), title);
  await button(card, 'Complete').click();
  await status(page, /Completed\./);
  await (await completed(page, title)).waitFor();
}

async function xp(page, companion = false) {
  await page.goto('/');
  const label = companion
    ? page.getByText(/^\d+ XP$/, { exact: false }).first()
    : page.getByRole('region', { name: 'Level and XP' }).getByText(/^\d+ lifetime XP$/);
  const value = Number.parseInt(await label.innerText(), 10);
  assert.ok(Number.isSafeInteger(value), 'XP total must be readable');
  return value;
}

async function individualQuest(page, title) {
  await page.goto('/quests');
  await button(page, '＋ New quest').click();
  await page.getByLabel('What will you do?').fill(title);
  await page.getByLabel('How often').selectOption('once');
  await button(page, 'Add quest').click();
  await status(page, /Added “.*”\. Complete it on your board for XP/);
}

async function journalReview(page, title) {
  await page.goto('/');
  const journal = page.getByRole('region', { name: 'Daily journal' });
  await journal.getByLabel('Your journal entry').fill('Today I completed ' + title);
  await button(journal, 'Review my day →').click();
  const match = journal.getByRole('checkbox', { name: new RegExp(title) });
  await match.waitFor();
  assert.equal(await match.isChecked(), true);
  for (const other of await journal.getByRole('checkbox').all()) {
    if (!(await other.locator('..').innerText()).includes(title)) await other.uncheck();
  }
  return journal;
}

export const trials = [
  ['Individual XP isolation', async ({ connor, izzy, tag }) => {
    const title = 'Fold practice towels ' + tag;
    const before = await xp(connor);
    const partner = await xp(izzy, true);
    await individualQuest(connor, title);
    const row = connor.getByRole('listitem').filter({ has: connor.getByText(title, { exact: true }) });
    await button(row, 'Complete').click();
    await status(connor, /complete\. \+\d+ XP/);
    await connor.reload();
    await connor.getByRole('heading', { name: 'Your board' }).waitFor();
    assert.ok(await xp(connor) > before, 'Personal completion must increase owner XP');
    assert.equal(await xp(izzy, true), partner, 'Partner XP changed');
  }],
  ['Quest assignment in both directions', async ({ connor, izzy, tag }) => {
    for (const [sender, recipient, senderIsCompanion, partner] of [
      [connor, izzy, false, 'Izzy'], [izzy, connor, true, 'Connor'],
    ]) {
      const senderXP = await xp(sender, senderIsCompanion);
      const recipientXP = await xp(recipient, !senderIsCompanion);
      const title = 'QA assignment for ' + partner + ' ' + tag;
      await send(sender, partner, title);
      await finish(recipient, title);
      await (await completed(sender, title)).waitFor();
      assert.equal(await xp(sender, senderIsCompanion), senderXP, 'Sender XP changed');
      assert.ok(await xp(recipient, !senderIsCompanion) > recipientXP, 'Assignee XP did not increase');
    }
  }],
];
