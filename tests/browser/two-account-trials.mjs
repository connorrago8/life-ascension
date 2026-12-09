import assert from 'node:assert/strict';

export const localTest = process.env.LA_DISPOSABLE_TEST_ACCOUNTS === 'yes'
  && process.env.LA_BASE_URL === 'http://127.0.0.1:3000';
export const testProject = localTest
  ? 'http://127.0.0.1:3000/quiet-days-test-api'
  : 'https://njqwwimzrsunheehnnnt.supabase.co';
const rest = new URL(testProject).pathname.replace(/\/$/, '') + '/rest/v1/';

function authenticated(request) {
  const payload = request.headers().authorization?.split('.')[1];
  if (!payload) return false;
  try { return JSON.parse(Buffer.from(payload, 'base64url').toString()).role === 'authenticated'; }
  catch { return false; }
}

export async function responseFor(page, endpoint, method = 'POST') {
  for (;;) {
    const response = await page.waitForResponse(item =>
      item.url().startsWith(testProject + '/rest/v1/' + endpoint) &&
      new URL(item.url()).pathname === rest + endpoint &&
      item.request().method() === method && authenticated(item.request()),
    );
    assert.ok(response.ok(), 'Unexpected TEST response for ' + endpoint);
    let body;
    // A response from the document that a reload or navigation just replaced has no body.
    // Wait for the matching response of the new document instead of failing the trial.
    try { body = await response.text(); } catch { continue; }
    return body ? JSON.parse(body) : null;
  }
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

// First-login and first-assignment tips are modal. Dismiss one if it shows so it cannot swallow clicks.
async function dismissTips(page) {
  const card = page.locator('.companion-tutorial-card');
  try { await card.waitFor({ state: 'visible', timeout: 1500 }); } catch { return; }
  await card.getByRole('button', { name: 'Skip', exact: true }).click();
  await card.waitFor({ state: 'hidden' });
}

async function hub(page, tab) {
  await page.goto('/together');
  await dismissTips(page);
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
  const form = sender.locator('#send-quest form').filter({ has: button(sender, 'Send quest') });
  await form.getByLabel('Title', { exact: true }).fill(title);
  await button(form, 'Send quest').click();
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
  await dismissTips(page);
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
  await button(journal, 'Save & review →').click();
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
    // A reload can issue an early quests read before the session is restored (it returns no rows).
    // Persistence means that a later authenticated read of the reloaded page includes the quest.
    const persisted = new Promise(resolve => {
      const check = async response => {
        const url = new URL(response.url());
        if (url.origin !== new URL(testProject).origin || url.pathname !== rest + 'quests'
          || !url.searchParams.get('select')?.startsWith('id,title') || response.request().method() !== 'GET') return;
        const rows = await response.json().catch(() => null);
        if (Array.isArray(rows) && rows.some(quest => quest.title === title)) { connor.off('response', check); resolve(true); }
      };
      connor.on('response', check);
      setTimeout(() => { connor.off('response', check); resolve(false); }, 15_000);
    });
    await connor.reload();
    assert.ok(await persisted, 'Personal quest missing after reload');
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
      const title = await offer.getByLabel('Title', { exact: true }).inputValue();
      assert.equal((await offer.getByLabel(/^Activities/).inputValue()).trim().split('\n').length, 1, 'Expected a single-activity date');
      await button(offer, 'Send proposal').click();
      await status(offer, /They can accept/);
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
    await button(waiting(izzy, declined), 'Pass for now').click();
    await status(izzy, /Passed for now/);

    const next = connor.getByRole('article').filter({ has: connor.getByRole('heading', { name: 'Next date', exact: true }) });
    await next.getByText(title, { exact: true }).waitFor();
    await button(next, 'Suggest another time').click();
    const newDate = new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Chicago' })
      .format(new Date(Date.now() + 8 * 86400000));
    await next.getByLabel('Date', { exact: true }).fill(newDate);
    await next.getByLabel(/^Time/).fill('20:25');
    await button(next, 'Send suggestion').click();
    await button(waiting(izzy, title), 'Accept').click();
    await status(izzy, /Date agreed/);

    const dates = [];
    for (const page of [connor, izzy]) {
      const [board] = await Promise.all([responseFor(page, 'rpc/couple_board'), hub(page, 'Dates')]);
      const accepted = board.quests.find(quest => quest.title === title);
      assert.ok(accepted?.dueAt, 'Accepted date was not persisted');
      dates.push(accepted.dueAt);
      await page.locator('summary').filter({ hasText: /^Passed for now \(/ }).click();
      await page.getByText(declined, { exact: true }).waitFor();
    }
    assert.equal(dates[0], dates[1]);
    const time = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'America/Chicago', weekday: 'long', hour: '2-digit', minute: '2-digit',
    }).format(new Date(dates[0]));
    assert.match(time, /20:25/);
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
  ['Hearts and couple check-in persistence', async ({ connor, izzy, tag, fixtures }) => {
    async function open(page) {
      const [hearts] = await Promise.all([responseFor(page, 'rpc/relationship_hearts'), hub(page, 'More')]);
      assert.ok(Number.isInteger(hearts?.hearts), 'Heart count missing');
      await page.getByText('Connection settings', { exact: true }).click();
      await page.getByRole('region', { name: 'Shared moments' }).getByText(hearts.hearts + ' hearts', { exact: true }).first().waitFor();
      return { hearts };
    }

    if (!fixtures.shared) return 'Set LA_SHARED_HEART_QUEST to the disposable pair’s ready shared quest.';
    const privateNote = 'QA private check in ' + tag;
    const sharedNote = 'QA shared check in ' + tag;
    const first = await open(connor);
    assert.ok(first.hearts.hearts < 10 && first.hearts.creditsTowardNext === 2,
      'TEST bond must be one shared credit short of a heart');
    const [ownerXP, companionXP] = await Promise.all([xp(connor), xp(izzy, true)]);
    for (const page of [connor, izzy]) {
      await page.goto('/quests/companionship');
      const shared = page.getByRole('listitem').filter({ has: page.getByText(fixtures.shared, { exact: true }) });
      await button(shared, 'Complete').click();
      await status(page, /your part is complete/i);
    }

    const afterQuest = await open(connor);
    assert.equal(afterQuest.hearts.hearts, first.hearts.hearts + 1);
    assert.equal(afterQuest.hearts.credits, first.hearts.credits + 1);
    assert.ok(await xp(connor) > ownerXP);
    assert.ok(await xp(izzy, true) > companionXP);
    await connor.goto('/more/check-ins');
    const entry = connor.getByRole('region', { name: 'Private check-in' });
    await button(entry, 'Write a check-in').click();
    await entry.getByLabel(/^What felt good/).fill(sharedNote);
    await entry.getByLabel(/^What felt heavy/).fill(privateNote);
    await button(entry, 'Save privately').click();
    const answer = connor.locator('article section').filter({ hasText: sharedNote });
    const saved = connor.locator('summary').filter({ hasText: /^Your check-ins/ });
    if (await saved.locator('..').getAttribute('open') === null) await saved.click();
    await button(answer, 'Share with Izzy').click();

    const shared = await read(izzy, '/more/check-ins', 'rpc/my_checkins_shared');
    assert.ok(!JSON.stringify(shared).includes(privateNote), 'Private check-in was sent to partner');
    assert.ok(JSON.stringify(shared).includes(sharedNote), 'The selected answer did not reach Izzy');
    const partner = await open(izzy);
    assert.equal(partner.hearts.hearts, afterQuest.hearts.hearts);
    assert.equal(partner.hearts.credits, afterQuest.hearts.credits);
    await connor.goto('/more/check-ins');
    if (await saved.locator('..').getAttribute('open') === null) await saved.click();
    await button(answer, 'Stop sharing').click();
  }],
  ['Wardrobe persistence and account isolation', async ({ connor, izzy }) => {
    const ownerGear = () => read(connor, '/character', 'rpc/get_earned_gear');
    const companionGear = () => read(izzy, '/character', 'rpc/companion_wardrobe');
    const ownerBefore = await ownerGear();
    const companionBefore = await companionGear();
    const hood = 'ashen-hood';
    assert.ok(ownerBefore.ownedItemIds.includes(hood) && !ownerBefore.equippedItemIds.includes(hood),
      'TEST owner needs an unlocked, unworn Ashen Hood');
    const item = companionBefore.items.find(entry => entry.owned && !entry.worn &&
      !companionBefore.items.some(other => other.worn && (other.wearSlot ?? other.slot) === (entry.wearSlot ?? entry.slot)));
    assert.ok(item, 'TEST companion needs an unequipped owned item in a free slot');
    const tier = izzy.locator('ol li').filter({ has: izzy.getByText(item.label, { exact: true }) });
    const currentlyWorn = izzy.locator('.cq-list li').filter({ hasText: item.label });
    const equipment = () => connor.getByRole('button', { name: /^Headwear: .*Choose equipment$/ }).click();
    const worn = wardrobe => wardrobe.items.filter(entry => entry.worn).map(entry => entry.id).sort();
    try {
      await equipment();
      await Promise.all([
        responseFor(connor, 'rpc/equip_earned_armor'),
        button(connor, 'Equip Ashen Hood').click(),
      ]);
      const ownerAfter = await ownerGear();
      assert.ok(ownerAfter.equippedItemIds.includes(hood));
      assert.deepEqual(worn(await companionGear()), worn(companionBefore), 'Owner equipment changed companion gear');

      const categoryTabs = izzy.getByRole('tablist', { name: 'Unlock categories' }).getByRole('tab');
      await categoryTabs.first().waitFor();
      for (const tab of await categoryTabs.all()) {
        if (await tier.isVisible()) break;
        await tab.click();
      }
      await button(tier, 'Wear').click();
      await button(tier, 'Take off').waitFor();
      const companionAfter = await companionGear();
      await button(currentlyWorn, 'Take off').waitFor();
      assert.deepEqual(worn(companionAfter), [...worn(companionBefore), item.id].sort());
      assert.equal(companionAfter.xp, companionBefore.xp);
      assert.deepEqual(await ownerGear(), ownerAfter, 'Companion equipment changed owner gear');
    } finally {
      const current = await companionGear();
      if (current.items.find(entry => entry.id === item.id)?.worn) {
        await button(currentlyWorn, 'Take off').click();
        await currentlyWorn.waitFor({ state: 'detached' });
      }
      if ((await ownerGear()).equippedItemIds.includes(hood)) {
        await equipment();
        await Promise.all([
          responseFor(connor, 'rpc/equip_earned_armor'),
          button(connor, 'Unequip Ashen Hood').click(),
        ]);
      }
    }
  }],
  ['Life Map persistence and account isolation', async ({ connor, izzy, tag }) => {
    const load = page => read(page, '/life-map', 'rpc/life_map_board');
    const edit = async (page, value) => {
      await button(page, 'Review map').click();
      const dialog = page.getByRole('dialog', { name: 'Build your Life Map' });
      await dialog.getByRole('textbox', { name: /^One-year mission/ }).fill(value);
      await button(dialog, 'Save').click();
      await status(page, /Life Map saved\. No XP awarded/);
    };
    const owner = await load(connor);
    const partner = await load(izzy);
    const ownMarker = 'QA owner map ' + tag;
    const partnerMarker = 'QA partner map ' + tag;
    try {
      await edit(connor, ownMarker);
      await load(izzy);
      await edit(izzy, partnerMarker);
      for (const [page, own, other] of [[connor, ownMarker, partnerMarker], [izzy, partnerMarker, ownMarker]]) {
        const map = await load(page);
        assert.equal(map.mission1y, own);
        assert.ok(!JSON.stringify(map).includes(other), 'Partner mission in private map payload');
        await page.getByRole('region', { name: 'One-year mission' }).getByText(own, { exact: true }).waitFor();
        assert.equal(await page.getByText(other, { exact: true }).count(), 0);
      }
    } finally {
      if ((await load(connor)).mission1y === ownMarker) await edit(connor, owner.mission1y ?? '');
      if ((await load(izzy)).mission1y === partnerMarker) await edit(izzy, partner.mission1y ?? '');
    }
  }],
  ['Finance, health, specialist and recap privacy', async ({ connor, izzy, fixtures }) => {
    function contains(data, marker) {
      return JSON.stringify(data).includes(marker);
    }
    await connor.goto('/finance');
    const [finance] = await Promise.all([
      responseFor(connor, 'rpc/finance_week_summary'),
      connor.getByRole('tab', { name: 'Import', exact: true }).click(),
    ]);
    assert.ok(finance.owner && contains(finance, fixtures.finance), 'Owner finance fixture missing from this week');
    await connor.getByRole('region', { name: 'Finance import' }).getByText(fixtures.finance, { exact: true }).waitFor();

    for (const [path, endpoint, marker] of [
      ['/health', 'health_notes', fixtures.health],
      ['/specialists', 'specialist_memory', fixtures.specialist],
    ]) {
      assert.ok(contains(await read(connor, path, endpoint, 'GET'), marker), 'Owner fixture missing for ' + endpoint);
    }

    const companionPrivateEndpoints = [];
    const privateEndpoints = /\/rest\/v1\/(?:rpc\/(?:finance_week_summary|finance_due_board)|health_notes|health_sleep_ingest|health_nutrition_days|specialist_memory)(?:\?|$)/;
    const record = request => {
      if (privateEndpoints.test(request.url())) companionPrivateEndpoints.push(new URL(request.url()).pathname);
    };
    izzy.on('request', record);
    try {
      for (const path of ['/finance', '/health', '/specialists']) {
        await izzy.goto(path);
        await izzy.waitForURL(url => url.pathname === '/');
        await izzy.getByRole('region', { name: 'Daily journal' }).waitFor();
        for (const marker of [fixtures.finance, fixtures.health, fixtures.specialist]) {
          assert.equal(await izzy.getByText(marker, { exact: false }).count(), 0, 'Private fixture on companion Home');
        }
      }
      assert.equal(companionPrivateEndpoints.length, 0, 'Companion requested private data after redirect');
    } finally {
      izzy.off('request', record);
    }

    const ownRecap = await read(connor, '/', 'rpc/couple_weekly_recap');
    const partnerRecap = await read(izzy, '/', 'rpc/couple_weekly_recap');
    for (const marker of [fixtures.finance, fixtures.health, fixtures.specialist]) {
      assert.ok(!contains(partnerRecap, marker), 'Private fixture included in companion recap');
    }
    if (!ownRecap.visible || !partnerRecap.visible) {
      assert.equal(ownRecap.visible, false);
      assert.equal(partnerRecap.visible, false);
      assert.ok(!partnerRecap.partners?.some(item => item.role === 'adventurer'), 'Closed recap exposed owner totals');
      return 'Private routes passed. The real weekly recap is closed.';
    }
    assert.ok(ownRecap.partners.some(item => item.role === 'adventurer' && Number.isFinite(item.xp)));
    assert.deepEqual(partnerRecap.partners.map(item => item.role), ['companion']);
  }],
  ['Journal completion and duplicate XP prevention', async ({ connor, izzy, tag }) => {
    const codeWord = tag.replace(/[0-9]/g, digit => String.fromCharCode(103 + Number(digit)));
    const title = 'Catalog rehearsal cue cards ' + codeWord;
    const before = await xp(connor);
    const partnerBefore = await xp(izzy, true);
    await individualQuest(connor, title);
    const second = await connor.context().newPage();
    try {
      const firstJournal = await journalReview(connor, title);
      const staleJournal = await journalReview(second, title);
      const [first] = await Promise.all([
        responseFor(connor, 'rpc/journal_entry_complete_quest'),
        button(firstJournal, 'Apply 1 choice').click(),
      ]);
      assert.equal(first.quest_completion_confirmed, true);
      assert.ok(first.xp_awarded > 0, 'First journal completion awarded no XP');
      await status(firstJournal, /1 quest completed.*XP/);
      const [duplicate] = await Promise.all([
        responseFor(second, 'rpc/journal_entry_complete_quest'),
        button(staleJournal, 'Apply 1 choice').click(),
      ]);
      assert.equal(duplicate.quest_completion_confirmed, true);
      assert.equal(duplicate.xp_awarded, 0);
      assert.equal(duplicate.quest_instance_id, first.quest_instance_id);
      assert.equal(duplicate.reward_status, 'already_awarded');
      assert.equal(await xp(connor), before + first.xp_awarded, 'Duplicate completion changed XP');
      assert.equal(await xp(izzy, true), partnerBefore, 'Journal changed partner XP');
    } finally {
      await second.close();
    }
  }],
];
