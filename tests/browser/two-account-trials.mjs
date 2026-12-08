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
  ['Date proposal, acceptance, decline and rescheduling', async ({ connor, izzy, tag }) => {
    await Promise.all([hub(connor, 'Dates'), hub(izzy, 'Dates')]);

    async function propose(activity) {
      const plan = connor.getByRole('region', { name: 'Plan a date' });
      await plan.getByLabel('Say it in one line').fill(activity + ' ' + tag + ' Friday at 7 pm');
      await button(plan, 'Plan it').click();
      const offer = plan.getByRole('region', { name: 'Date night plan' });
      const title = await offer.getByRole('heading').innerText();
      assert.equal(await offer.getByRole('listitem').count(), 1, 'Expected a single-activity date');
      await button(offer, 'Propose this night').click();
      await status(offer, /Planning earns no XP/);
      return title;
    }
    function waiting(page, title) {
      return page.getByRole('article', { name: 'Waiting' }).getByText(title, { exact: true }).locator('..');
    }

    const title = await propose('Coffee');
    // Izzy was already viewing Dates. Seeing the proposal cannot rely on navigation.
    await button(waiting(izzy, title), 'Accept').click();
    await status(izzy, /Date agreed/);
    const declined = await propose('A museum visit');
    await button(waiting(izzy, declined), 'Decline').click();
    await status(izzy, /Declined\. No penalty/);

    const next = connor.getByRole('article').filter({ has: connor.getByRole('heading', { name: 'Next date', exact: true }) });
    await next.getByText(title, { exact: true }).waitFor();
    await next.getByText('Reschedule date', { exact: true }).click();
    await next.getByLabel('Day', { exact: true }).selectOption('6');
    await next.getByLabel('Time', { exact: true }).fill('20:25');
    await button(next, 'Pick another time').click();
    await button(waiting(izzy, title), 'Accept').click();
    await status(izzy, /Date agreed/);

    const dates = [];
    for (const page of [connor, izzy]) {
      const [board] = await Promise.all([responseFor(page, 'rpc/couple_board'), hub(page, 'Dates')]);
      const accepted = board.quests.find(quest => quest.title === title);
      assert.ok(accepted?.dueAt, 'Accepted date was not persisted');
      dates.push(accepted.dueAt);
      await page.locator('summary').filter({ hasText: /^Declined$/ }).click();
      await page.getByText(declined, { exact: true }).waitFor();
    }
    assert.equal(dates[0], dates[1]);
    const time = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'America/Chicago', weekday: 'long', hour: '2-digit', minute: '2-digit',
    }).format(new Date(dates[0]));
    assert.match(time, /Saturday.*20:25/);
  }],
  ['Secret reward visibility and reveal', async ({ connor, izzy, tag }) => {
    const title = 'QA secret quest ' + tag;
    const secret = 'QA secret reward ' + tag;
    await izzy.goto('/izzy/quests');
    await button(izzy, 'Write your own').click();
    await izzy.getByLabel('Quest', { exact: true }).fill(title);
    await izzy.getByLabel('Secret reward (optional)').fill(secret);
    await button(izzy, 'Send to Connor').click();
    await status(izzy, /reward stays secret/);

    await izzy.goto('/izzy/quests?tab=rewards');
    await izzy.getByText(secret, { exact: true }).waitFor();
    const [board, region] = await Promise.all([responseFor(connor, 'rpc/companion_state'), queue(connor)]);
    await assignment(region, title).waitFor();
    assert.ok(!JSON.stringify(board).includes(secret), 'Unfinished reward leaked in recipient payload');
    assert.equal(await connor.getByText(secret, { exact: false }).count(), 0);
    await finish(connor, title);
    await (await completed(connor, title)).getByText('Reward from Izzy: ' + secret, { exact: false }).waitFor();
    await izzy.goto('/izzy/quests?tab=rewards');
    await button(izzy.getByRole('article').filter({ hasText: secret }), 'Mark given').waitFor();
  }],
];
