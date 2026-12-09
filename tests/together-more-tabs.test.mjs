import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const page = readFileSync(new URL('../app/(app)/companion/page.tsx', import.meta.url), 'utf8');

test('Together More groups partner, activity, and plans into focused sections', () => {
  assert.match(page, /const MORE_TABS = \['Partner', 'Activity', 'Plans & rewards'\]/);
  assert.match(page, /aria-label="Together More sections"/);
  for (const tab of ['Partner', 'Activity', 'Plans & rewards']) {
    assert.match(page, new RegExp(`hidden=\\{moreTab !== '${tab.replace(/[.*+?^${}()|[\\]\\]/g, '\\$&')}'\\}`));
  }

  const partnerSection = page.match(/hidden=\{moreTab !== 'Partner'\}([\s\S]*?)<\/div>\s*<div className="together-more-section" hidden=\{moreTab !== 'Activity'\}/)?.[1] ?? '';
  const activitySection = page.match(/hidden=\{moreTab !== 'Activity'\}([\s\S]*?)<\/div>\s*<div className="together-more-section" hidden=\{moreTab !== 'Plans & rewards'\}/)?.[1] ?? '';
  const plansSection = page.match(/hidden=\{moreTab !== 'Plans & rewards'\}([\s\S]*?)<\/div>\s*<\/div>/)?.[1] ?? '';

  assert.match(partnerSection, /Connection settings|Invitation status/);
  assert.match(partnerSection, /How it works/);
  assert.match(partnerSection, /KindnessCard/);
  assert.doesNotMatch(page, /CheckInCard/);
  assert.match(activitySection, /Log their activity/);
  assert.match(activitySection, /Activity history/);
  assert.match(plansSection, /<CompanionHome/);
  assert.doesNotMatch(plansSection, /<details/);
  assert.match(page, /const HUB_TABS = \['Quests', 'Dates', 'Goals', 'More'\]/);
});

test('Together More sections have responsive tab sizing and hide inactive content', () => {
  const styles = readFileSync(new URL('../app/couple.css', import.meta.url), 'utf8');
  assert.match(styles, /\.together-more-tabs\s*\{\s*grid-template-columns:\s*repeat\(3, minmax\(0, 1fr\)\)/);
  assert.match(styles, /\.together-more-section\[hidden\]\s*\{\s*display:\s*none !important/);
});
