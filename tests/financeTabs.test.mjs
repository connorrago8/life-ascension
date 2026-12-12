import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const read = path => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');

test('Finance workspace groups payday, due dates, import, and templates into accessible tabs', () => {
  const workspace = read('components/ascension/FinanceWorkspace.tsx');
  const page = read('app/(app)/finance/page.tsx');
  const css = read('app/style.css');
  for (const label of ['Payday', 'Due dates', 'Import', 'Templates']) assert.ok(workspace.includes(`label: '${label}'`), label);
  assert.match(workspace, /role="tablist" aria-label="Finance sections"/);
  assert.match(workspace, /aria-selected={section === item\.id}/);
  for (const section of ['payday', 'due-dates', 'import', 'templates']) {
    assert.match(workspace, new RegExp(`['"]?${section}['"]?`));
  }
  assert.match(page, /payday={<><MoneyQuests \/><FinancePanel \/><TreasuryTuning \/><StarterQuests specialist="finance" hidePayday \/><\/?>/);
  assert.match(page, /dueDates={<FinanceDueList \/>}/);
  assert.match(page, /financeImport={<FinanceImport \/>}/);
  assert.match(page, /templates={<><GamblingPractice \/><TrackTemplates track="finance" hidePayday \/><CategoryBoard only="finance" limit={null} hidePayday \/><\/?>/);
  assert.equal((page.match(/<FinancePanel \/>/g) ?? []).length, 1);
  assert.match(css, /\.finance-tabs[\s\S]*?grid-template-columns: repeat\(4, minmax\(0, 1fr\)\)/);
  assert.match(css, /\.finance-tab[\s\S]*?min-height: 44px/);
});

test('Payday is rendered only by its dedicated panel on Finance', () => {
  const page = read('app/(app)/finance/page.tsx');
  const starter = read('components/ascension/StarterQuests.tsx');
  const board = read('components/ascension/CategoryBoard.tsx');
  assert.match(page, /<StarterQuests specialist="finance" hidePayday \/>/);
  assert.match(page, /<CategoryBoard only="finance" limit={null} hidePayday \/>/);
  assert.match(starter, /hidePayday = false/);
  assert.match(starter, /assignment\.ruleId\.startsWith\('finance\.payday_'\)/);
  assert.match(board, /hidePayday = false/);
  assert.match(board, /owner && only !== 'health' && !hidePayday/);
  const templates = read('components/ascension/TrackTemplates.tsx');
  assert.match(templates, /hidePayday = false/);
  assert.match(templates, /row\.id === 'payday_check'/);
});

test('new Finance Preview branch is listed only in existing TEST branch guards', () => {
  const branch = 'codex/finance-tabs-20261209';
  for (const path of [
    'scripts/verify-deployment-env.mjs',
    'scripts/verify-qa-browser-bundle-after-build.mjs',
    'scripts/verify-qa-preview-env-metadata.mjs',
    'lib/supabaseRuntimeConfig.ts',
  ]) assert.ok(read(path).includes(branch), path);
});
