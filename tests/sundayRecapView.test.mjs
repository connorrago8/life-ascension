import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { homeRecapLines } from '../lib/recapTemplate.ts';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');

function renderRecap(facts, viewer) {
  const lines = homeRecapLines(facts, viewer);
  return `<h2>${lines[0]}</h2>${lines.slice(1).map((line) => `<p>${line}</p>`).join('')}`;
}

const facts = {
  weekStart: '2026-11-08',
  weekEnd: '2026-11-15',
  connorXp: 40,
  connorLevel: 4,
  izzyXp: 10,
  izzyLevel: 2,
  coupleQuestsCompleted: 1,
  bestMomentTitle: null,
  coupleQuestTitle: 'A walk',
  unlockNames: [],
  nextQuestTitle: null,
  seed: 'izzy-week',
  ownStreak: null,
  ownQuestsDone: null,
};

test('Izzy’s recap omits Connor’s numbers and private finance or health fields', () => {
  const html = renderRecap(facts, 'companion');
  assert.match(read('app/(app)/companion/CompanionHome.tsx'), /SundayRecapCard viewer="companion"/);
  assert.match(read('components/quests/PersonalQuestBoard.tsx'), /TogetherQuestPanel plansOnly viewer="companion"/);
  assert.match(read('components/quests/TogetherQuestPanel.tsx'), /viewer=\{plansOnly \? 'companion' : viewer\}/);
  assert.match(read('app/(app)/page.tsx'), /SundayRecapCard viewer="owner"/);
  assert.match(read('components/couple/SundayRecapCard.tsx'), /homeRecapLines\(facts, viewer\)/);
  assert.doesNotMatch(html, /Connor/);
  assert.doesNotMatch(html, /40/);
  assert.doesNotMatch(html, /finance|health score|transaction|nutrition|kcal|\$|amount/i);
  assert.match(html, /Izzy: \+10 XP/);
  assert.match(html, /Streak: unknown/);
  assert.match(html, /Quests completed: unknown/);
  assert.match(html, /Together: 1 couple quests/);
  const owner = homeRecapLines(facts, 'owner').join('\n');
  assert.match(owner, /Connor: \+40 XP/);
  const push = read('supabase/migrations/202611140003_engagement_pwa_push.sql');
  const questPush = push.slice(push.indexOf('engagement_on_companion_quest'), push.indexOf('engagement_on_xp_award'));
  assert.match(questPush, /New quest:/);
  assert.match(questPush, /Completed:/);
  assert.doesNotMatch(questPush, /xp|level|streak/i);
});

test('missing recap numbers stay unknown', () => {
  const lines = homeRecapLines({ ...facts, izzyXp: null, izzyLevel: null, coupleQuestsCompleted: null, ownStreak: -1 }, 'companion');
  assert.match(lines.join('\n'), /Izzy: \+unknown XP · Level unknown/);
  assert.match(lines.join('\n'), /Streak: unknown/);
  assert.match(lines.join('\n'), /Together: unknown couple quests/);
  assert.doesNotMatch(lines.join('\n'), /Connor|\+0 XP|Level 0|Streak: -1/);
});
