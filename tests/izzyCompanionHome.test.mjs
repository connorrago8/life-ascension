import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync, readdirSync } from 'node:fs';
import { DAILY_GAMES, IZZY_CONFIG, MAX_DAILY_GAME_XP, REWARD_LADDER, SEND_TEMPLATES, STREAK_REWARDS, dailyGameXp } from '../lib/izzyCompanion/config.ts';
import { nextReward, pickLook, streakReward, visibleLadder } from '../lib/izzyCompanion/ladder.ts';
import { expectedWordle, markGuess, memoryDeck, numberPuzzle, parseWordleShare, wordOfDay, WORD_LIST } from '../lib/izzyCompanion/games.ts';
import { PASS_TIERS } from '../lib/companionPass.ts';

const MIG = '20261211213000_companion_daily_games';
const sql = readFileSync(new URL('../supabase/migrations/' + MIG + '.sql', import.meta.url), 'utf8');
const down = readFileSync(new URL('../supabase/rollbacks/' + MIG + '_down.sql', import.meta.url), 'utf8');
const DAY = '2026-12-11';

test('ladder covers levels 1 to 10 and outfits match the server wardrobe pass', () => {
  assert.deepEqual(REWARD_LADDER.map((s) => s.level), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  for (const step of REWARD_LADDER) for (const r of step.rewards.filter((x) => x.kind === 'outfit')) {
    assert.ok(PASS_TIERS.some((t) => t.grantKind === 'level' && t.unlockLevel === step.level && t.label === r.label), r.label);
  }
});

test('level 10 is always a mystery in previews', () => {
  const n = nextReward(9);
  assert.equal(n.level, 10);
  assert.deepEqual(n.rewards.map((r) => r.kind), ['mystery']);
  const row = visibleLadder(5).find((s) => s.level === IZZY_CONFIG.mysteryLevel);
  assert.deepEqual(row.rewards.map((r) => r.kind), ['mystery']);
  assert.equal(nextReward(3).level, 4);
});

test('no cat, pet or treat wording anywhere in the companion redesign', () => {
  const files = [
    ...readdirSync(new URL('../components/izzy/', import.meta.url)).map((f) => '../components/izzy/' + f),
    '../lib/izzyCompanion/config.ts', '../lib/izzyCompanion/ladder.ts', '../lib/izzyCompanion/games.ts',
    '../app/(app)/companion/home/page.tsx', '../app/izzy-companion.css',
    '../supabase/migrations/' + MIG + '.sql',
  ];
  for (const f of files) {
    const text = readFileSync(new URL(f, import.meta.url), 'utf8').toLowerCase();
    assert.doesNotMatch(text, /\b(cat|cats|kitten|kitty|pet|pets|treat|treats|paw|meow|purr\w*)\b/, f);
  }
  assert.ok(!WORD_LIST.some((w) => /CAT|PURR|PAW/.test(w)));
});

test('client XP matches the server copy; daily cap is small and positive', () => {
  for (const id of ['checkin', 'word', 'memory', 'number', 'wordle']) {
    assert.match(sql, new RegExp("when '" + id + "' then " + dailyGameXp(id) + '\\b'));
  }
  assert.ok(MAX_DAILY_GAME_XP > 0 && MAX_DAILY_GAME_XP <= 15);
  assert.equal(DAILY_GAMES.length, 4);
});

test('migration is owner-only, idempotent per day, and keeps other XP terms', () => {
  assert.match(sql, /unique \(owner_id, game_day, game\)/);
  assert.match(sql, /using \(owner_id = \(select auth\.uid\(\)\)\)/);
  assert.match(sql, /on conflict \(owner_id, game_day, game\) do nothing/);
  assert.match(sql, /revoke all on function public\.companion_daily_play\(text, jsonb\) from public, anon/);
  assert.doesNotMatch(sql, /create or replace function public\.lifetime_xp_total/);
  assert.match(sql, /strpos\(v_def, 'companion_daily_plays'\) = 0/);
  assert.match(sql, /check \(xp_awarded between 0 and 10\)/);
  assert.match(down, /drop table if exists public\.companion_daily_plays/);
  assert.match(down, /drop function if exists public\.companion_daily_play\(text, jsonb\)/);
});

test('streak rewards and look picking only use earned items', () => {
  assert.equal(streakReward(0).next.days, 3);
  assert.equal(streakReward(7).earned.length, 2);
  assert.deepEqual(pickLook(2, { scene: 'rooftop', glow: 'gold' }), { scene: 'alley', glow: 'none' });
  assert.deepEqual(pickLook(9, { scene: 'market', glow: 'rose' }), { scene: 'market', glow: 'rose' });
  assert.deepEqual(STREAK_REWARDS.map((r) => r.days), [3, 7, 14, 30]);
  assert.equal(SEND_TEMPLATES.length, 4);
});

test('daily puzzles are deterministic and solvable', () => {
  assert.equal(wordOfDay(DAY), wordOfDay(DAY));
  assert.ok(WORD_LIST.every((w) => /^[A-Z]{5}$/.test(w)));
  assert.deepEqual(markGuess('CROWN', 'CROWN'), ['hit', 'hit', 'hit', 'hit', 'hit']);
  assert.deepEqual(memoryDeck(DAY), memoryDeck(DAY));
  assert.equal(memoryDeck(DAY).length, 12);
  const { tiles, target } = numberPuzzle(DAY);
  let ok = false;
  for (let a = 0; a < 9; a++) for (let b = a + 1; b < 9; b++) for (let c = b + 1; c < 9; c++) if (tiles[a] + tiles[b] + tiles[c] === target) ok = true;
  assert.ok(ok);
});

test('wordle share parser accepts today and rejects other days or bad grids', () => {
  const n = expectedWordle(DAY);
  assert.equal(parseWordleShare('Wordle ' + n.toLocaleString('en-US') + ' 3/6\n\n⬛🟨⬛⬛⬛\n⬛🟩🟨⬛⬛\n🟩🟩🟩🟩🟩', DAY).ok, true);
  assert.equal(parseWordleShare('Wordle ' + (n - 5) + ' 1/6\n🟩🟩🟩🟩🟩', DAY).ok, false);
  assert.equal(parseWordleShare('Wordle ' + n + ' 2/6\n🟩🟩🟩🟩🟩\n🟩🟩🟩🟩🟩', DAY).ok, false);
});
