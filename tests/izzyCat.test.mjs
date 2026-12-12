import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { CAT_CONFIG, CAT_FURS, CAT_GAMES, CAT_ITEMS, CAT_STAGES } from '../lib/cat/config.ts';
import { catMood, cleanCatName, quipFor, stageFor, toggleWorn, traitsFor } from '../lib/cat/model.ts';
import { expectedWordle, parseWordleShare } from '../lib/cat/wordle.ts';
import { markGuess, memoryDeck, numberPuzzle, wordOfDay, WORD_LIST } from '../lib/cat/dailyGames.ts';

const sql = readFileSync(new URL('../supabase/migrations/20261211195000_izzy_cat.sql', import.meta.url), 'utf8');
const down = readFileSync(new URL('../supabase/rollbacks/20261211195000_izzy_cat_down.sql', import.meta.url), 'utf8');
const DAY = '2026-12-11';

test('growth stages follow the spec', () => {
  assert.deepEqual(CAT_STAGES.map((s) => [s.level, s.id]), [[10, 'kitten'], [15, 'young'], [20, 'show'], [30, 'champion'], [40, 'queen'], [50, 'galaxy']]);
  assert.equal(stageFor(14).id, 'kitten');
  assert.equal(traitsFor(15).quips, true);
  assert.equal(traitsFor(19).tiara, false);
  assert.equal(traitsFor(20).tiara, true);
  assert.equal(traitsFor(30).title, 'Princess');
  assert.equal(traitsFor(30).cape, true);
  assert.equal(traitsFor(40).title, 'Queen of the Crawl');
  assert.equal(traitsFor(50).galaxyGlow, true);
  assert.equal(quipFor(DAY, 14), null);
  assert.equal(quipFor(DAY, 15), quipFor(DAY, 15));
});

test('never sad, only napping', () => {
  assert.equal(catMood(true, false), 'sleeping');
  assert.equal(catMood(true, true), 'awake');
  assert.equal(catMood(false, false), 'awake');
});

test('server catalog matches lib/cat/config.ts', () => {
  assert.match(sql, new RegExp('unlock_level integer not null default ' + CAT_CONFIG.unlockLevel));
  for (const g of CAT_GAMES) assert.match(sql, new RegExp("\\('" + g.id + "', " + g.treats + ', '));
  for (const f of CAT_FURS) assert.match(sql, new RegExp("\\('" + f.id + "', " + f.unlockLevel + ', '));
  for (const i of CAT_ITEMS) {
    const row = "('" + i.id + "', '" + i.slot + "', '" + i.source + "', " + (i.price ?? 'null') + ', ' + (i.streakDays ?? 'null') + ', ';
    assert.ok(sql.includes(row), row);
  }
  assert.equal(CAT_ITEMS.find((i) => i.id === 'golden_bowl')?.streakDays, 30);
  assert.deepEqual(CAT_ITEMS.filter((i) => i.source === 'shop').map((i) => i.id).sort(), ['battle_collar', 'bow', 'cape', 'crown', 'sunglasses']);
});

test('owner-only RLS, companion-only writes, no XP, reversible', () => {
  for (const t of ['cat_companions', 'cat_items_owned', 'cat_game_plays']) assert.ok(sql.includes("'" + t + "'"));
  assert.match(sql, /force row level security/);
  assert.match(sql, /using \(\(select auth\.uid\(\)\) = owner_id\)/);
  assert.doesNotMatch(sql, /grant (insert|update|delete|all)/i);
  assert.match(sql, /b\.status = 'active' and b\.companion_id = v/);
  assert.doesNotMatch(sql, /insert into public\.(xp_ledger|companion_xp_ledger)/);
  assert.doesNotMatch(sql, /random\(/);
  assert.match(sql, /on conflict \(owner_id, game_day, game\) do nothing/);
  assert.match(sql, /treats integer not null default 0 check \(treats >= 0\)/);
  for (const fn of ['cat_record_play', 'cat_buy', 'cat_set_look', 'cat_set_name', 'cat_open_carrier', 'cat_state']) assert.match(down, new RegExp('drop function if exists public\\.' + fn));
});

test('Wordle share parser', () => {
  assert.equal(expectedWordle(DAY), 2001);
  const ok = parseWordleShare('Wordle 2,001 3/6*\n\n⬛🟨⬛⬛⬛\n🟨🟩⬛🟩⬛\n🟩🟩🟩🟩🟩', DAY);
  assert.ok(ok.ok && ok.share.score === 3 && ok.share.hard);
  assert.ok(parseWordleShare('Wordle 2,000 X/6\n' + '⬛🟨⬛⬛⬛\n'.repeat(6), DAY).ok);
  assert.ok(parseWordleShare('Wordle 2,001 2/6\n⬜🟦⬜⬜⬜\n🟧🟧🟧🟧🟧', DAY).ok, 'high contrast');
  assert.equal(parseWordleShare('Wordle 1,900 1/6\n🟩🟩🟩🟩🟩', DAY).ok, false);
  assert.equal(parseWordleShare('Wordle 2,001 2/6\n🟩🟩🟩🟩\n🟩🟩🟩🟩🟩', DAY).ok, false);
  assert.equal(parseWordleShare('Wordle 2,001 2/6\n🟩🟩🟩🟩🟩\n🟩🟩🟩🟩🟩', DAY).ok, false);
  assert.equal(parseWordleShare('Wordle 2,001 3/6\n⬛⬛⬛⬛⬛\n🟩🟩🟩🟩🟩', DAY).ok, false);
  assert.equal(parseWordleShare('hello', DAY).ok, false);
});

test('daily games are deterministic and solvable', () => {
  assert.ok(WORD_LIST.every((w) => /^[A-Z]{5}$/.test(w)));
  assert.equal(wordOfDay(DAY), wordOfDay(DAY));
  assert.deepEqual(markGuess('TIARA', 'TIARA'), ['hit', 'hit', 'hit', 'hit', 'hit']);
  assert.deepEqual(markGuess('AABBB', 'XAAXX'), ['near', 'hit', 'miss', 'miss', 'miss']);
  const deck = memoryDeck(DAY);
  assert.equal(deck.length, 12);
  assert.deepEqual(memoryDeck(DAY), deck);
  for (const d of ['2026-12-11', '2026-12-12', '2027-01-01']) {
    const { tiles, target } = numberPuzzle(d);
    let found = false;
    for (let a = 0; a < 9; a++) for (let b = a + 1; b < 9; b++) for (let c = b + 1; c < 9; c++) if (tiles[a] + tiles[b] + tiles[c] === target) found = true;
    assert.ok(found, d);
  }
});

test('outfits swap per slot and names are clean', () => {
  assert.deepEqual(toggleWorn(['bow'], 'crown'), ['crown']);
  assert.deepEqual(toggleWorn(['bow', 'sunglasses'], 'sunglasses'), ['bow']);
  assert.equal(cleanCatName('  Donut '), 'Donut');
  assert.equal(cleanCatName(''), null);
  assert.equal(cleanCatName('<b>'), null);
});

import { CAT_FURNITURE } from '../lib/cat/config.ts';
import { catRevealed, furnitureFor } from '../lib/cat/model.ts';
test('furniture is revealed only when reached', () => {
  assert.deepEqual(CAT_FURNITURE.map((f) => [f.id, f.level]), [['cat_house', 10], ['cat_tree', 15], ['litter_box', 20]]);
  assert.deepEqual(furnitureFor(9), []);
  assert.deepEqual(furnitureFor(10).map((f) => f.id), ['cat_house']);
  assert.deepEqual(furnitureFor(15).map((f) => f.id), ['cat_house', 'cat_tree']);
  assert.deepEqual(furnitureFor(20).map((f) => f.id), ['cat_house', 'cat_tree', 'litter_box']);
});
test('surprise: nothing before the reveal level', () => {
  assert.equal(catRevealed(9, 10, false), false);
  assert.equal(catRevealed(10, 10, false), true);
  assert.equal(catRevealed(5, 10, true), true);
  const card = readFileSync(new URL('../components/cat/CatCarrierCard.tsx', import.meta.url), 'utf8');
  const screen = readFileSync(new URL('../components/cat/CatScreen.tsx', import.meta.url), 'utf8');
  assert.doesNotMatch(card + screen, /Something arrives at level|Unlocks at level|This cat is Izzy/);
  assert.match(screen, /if \(!state\.eligible\) return <RoleRedirect href="\/" \/>/);
});
