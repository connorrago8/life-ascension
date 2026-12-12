/** Weekly chore co-op board. The live database behavior is in tests/sql/chore_board_smoke.sql. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { choreWeek, isLiveWeek, localFiveAm, resetCountdown } from '../lib/chores/week.ts';
import {
  choreState, completeMessage, frequencyLabel, groupByArea, parseBoard, parseComplete, partnerName, progressPercent, whoLabel,
} from '../lib/chores/board.ts';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const CHICAGO = 'America/Chicago';

test('the board week is Monday 05:00 to the next Monday 05:00 Chicago', () => {
  // Sunday 2026-12-13 23:59 CST is still the week of Monday 2026-12-07.
  assert.equal(choreWeek(new Date('2026-12-14T05:59:00Z'), CHICAGO).weekStart, '2026-12-07');
  // Monday 04:59 CST (10:59Z) is still last week; 05:00 CST (11:00Z) starts the new one.
  assert.equal(choreWeek(new Date('2026-12-14T10:59:00Z'), CHICAGO).weekStart, '2026-12-07');
  assert.equal(choreWeek(new Date('2026-12-14T11:00:00Z'), CHICAGO).weekStart, '2026-12-14');
  assert.equal(choreWeek(new Date('2026-12-14T11:00:00Z'), CHICAGO).nextWeekStart, '2026-12-21');
  // Friday Dec 11 2026 sits in the week that started Dec 7.
  assert.equal(choreWeek(new Date('2026-12-12T02:00:00Z'), CHICAGO).weekStart, '2026-12-07');
});

test('reset instant is Monday 05:00 local, and DST does not move it', () => {
  assert.equal(choreWeek(new Date('2026-12-12T02:00:00Z'), CHICAGO).resetsAt.toISOString(), '2026-12-14T11:00:00.000Z', 'CST = UTC-6');
  // Week of Monday 2026-03-02 ends Monday 03-09, the day after spring forward: 05:00 CDT = 10:00Z.
  assert.equal(choreWeek(new Date('2026-03-04T18:00:00Z'), CHICAGO).resetsAt.toISOString(), '2026-03-09T10:00:00.000Z');
  // Fall back is Sunday 2026-11-01; the next reset Monday 11-02 05:00 CST = 11:00Z.
  assert.equal(choreWeek(new Date('2026-10-28T18:00:00Z'), CHICAGO).resetsAt.toISOString(), '2026-11-02T11:00:00.000Z');
  assert.equal(localFiveAm('2026-12-14', CHICAGO).toISOString(), '2026-12-14T11:00:00.000Z');
});

test('a board stays live until the reset instant, then belongs to last week', () => {
  const week = '2026-12-07';
  assert.equal(isLiveWeek(week, new Date('2026-12-14T10:59:59Z'), CHICAGO), true);
  assert.equal(isLiveWeek(week, new Date('2026-12-14T11:00:00Z'), CHICAGO), false);
  assert.equal(isLiveWeek('2026-12-14', new Date('2026-12-14T11:00:00Z'), CHICAGO), true);
});

test('reset countdown reads days, hours and minutes and never goes negative', () => {
  const reset = new Date('2026-12-14T11:00:00Z');
  assert.equal(resetCountdown(new Date('2026-12-11T07:00:00Z'), reset), '3d 4h');
  assert.equal(resetCountdown(new Date('2026-12-14T05:48:00Z'), reset), '5h 12m');
  assert.equal(resetCountdown(new Date('2026-12-14T10:45:00Z'), reset), '15m');
  assert.equal(resetCountdown(new Date('2026-12-14T12:00:00Z'), reset), 'under 1m');
});

const ME = '11111111-1111-1111-1111-111111111111';
const THEM = '22222222-2222-2222-2222-222222222222';
const raw = (items, extra = {}) => ({
  me: ME, role: 'adventurer', week_start: '2026-12-07', resets_at: '2026-12-14T11:00:00Z', items,
  total: items.length, done: items.filter((i) => i.done_at).length, my_done: 0, partner_done: 0, my_xp: 0, my_bonus_xp: 0,
  cleared: false, clear_bonus_xp: 15, ...extra,
});
const item = (id, over = {}) => ({ id, key: 'dishes', slot: 1, slots: 1, name: 'Dishes', area: 'Kitchen', xp: 5, claimed_by: null, done_by: null, done_at: null, ...over });

test('parseBoard keeps valid rows, drops junk, and rejects a broken payload', () => {
  const board = parseBoard(raw([item('a'), { nope: true }, item('b', { claimed_by: THEM })]));
  assert.equal(board.items.length, 2);
  assert.equal(board.clearBonusXp, 15);
  assert.equal(board.resetsAt.toISOString(), '2026-12-14T11:00:00.000Z');
  assert.equal(parseBoard(null), null);
  assert.equal(parseBoard({ me: ME }), null);
  assert.equal(parseBoard(raw([item('a')], { resets_at: 'not a date' })), null);
});

test('chore state follows who claimed or finished it', () => {
  assert.equal(choreState(parseBoard(raw([item('a')])).items[0], ME), 'open');
  assert.equal(choreState({ ...item('a'), claimedBy: ME, doneAt: null }, ME), 'mine');
  assert.equal(choreState({ ...item('a'), claimedBy: THEM, doneAt: null }, ME), 'theirs');
  assert.equal(choreState({ ...item('a'), claimedBy: THEM, doneAt: '2026-12-11T20:00:00Z' }, ME), 'done');
});

test('progress is a clamped whole percent and an empty board is zero', () => {
  assert.equal(progressPercent(0, 0), 0);
  assert.equal(progressPercent(3, 20), 15);
  assert.equal(progressPercent(20, 20), 100);
  assert.equal(progressPercent(25, 20), 100);
  assert.equal(progressPercent(-2, 20), 0);
});

test('labels: frequency, partner and who-did-it, with no pet or reward-pool wording', () => {
  assert.equal(frequencyLabel(1), 'Weekly');
  assert.equal(frequencyLabel(3), '3× a week');
  assert.equal(frequencyLabel(7), 'Daily');
  assert.equal(partnerName('companion'), 'Connor');
  assert.equal(partnerName('adventurer'), 'Izzy');
  assert.equal(whoLabel(ME, { me: ME, role: 'companion' }), 'You');
  assert.equal(whoLabel(THEM, { me: ME, role: 'companion' }), 'Connor');
  const groups = groupByArea(parseBoard(raw([item('a'), item('b', { area: 'Bedroom', done_at: 'x', done_by: ME }), item('c')])).items);
  assert.deepEqual(groups.map((g) => [g.area, g.items.length, g.done]), [['Kitchen', 2, 0], ['Bedroom', 1, 1]]);
});

test('complete messages show only the caller\'s own XP', () => {
  assert.equal(completeMessage(parseComplete({ ok: true, xp_awarded: 5, bonus_xp: 0, cleared: false, already: false })), '+5 XP');
  assert.match(completeMessage(parseComplete({ ok: true, xp_awarded: 5, bonus_xp: 15, cleared: true })), /\+15 XP for clearing/);
  assert.match(completeMessage(parseComplete({ ok: true, already: true })), /already finished/);
  assert.equal(parseComplete({ ok: false }), null);
});

test('SQL contract: one-time pay, personal ledgers, weekly boundary, RLS and a rollback', () => {
  const up = read('supabase/migrations/20261211220000_chore_board.sql');
  const down = read('supabase/rollbacks/20261211220000_chore_board_down.sql');
  // Pays once: a done chore returns early, a source key is unique, and the bonus row is the primary key.
  assert.match(up, /if it\.done_at is not null then\s+return/);
  assert.match(up, /primary key \(bond_id, week_start, user_id\)/);
  assert.match(up, /on conflict \(source_key\) do nothing/);
  // Personal ledgers only: inviter -> xp_ledger, companion -> companion_xp_ledger, never both.
  assert.match(up, /if p_user = p_bond\.inviter_id then[\s\S]*insert into public\.xp_ledger[\s\S]*else[\s\S]*insert into public\.companion_xp_ledger/);
  assert.match(up, /chore_pay\(b, u, /);
  // No negative XP anywhere.
  assert.doesNotMatch(up, /xp[^;\n]*-\s*\d/i);
  assert.match(up, /clear_bonus_xp integer not null default 15 check \(clear_bonus_xp between 0 and 100\)/);
  assert.match(up, /xp integer not null check \(xp between 1 and 50\)/);
  // Weekly boundary uses the shared game-day helpers (Monday 05:00).
  assert.match(up, /quest_week_start\(public\.quest_game_day\(/);
  assert.match(up, /interval '5 hours'/);
  // RLS: forced, couple-only read, no client write grants, config is private.
  assert.match(up, /alter table public\.chore_items force row level security/);
  assert.match(up, /grant select on public\.chore_items to authenticated/);
  assert.doesNotMatch(up, /grant (insert|update|delete)/i);
  assert.match(up, /revoke all on private\.chore_config from public, anon, authenticated, service_role/);
  assert.match(up, /revoke all on function public\.chore_complete\(uuid\) from public, anon/);
  // Prod is never touched; the rollback exists and drops what the migration made.
  assert.doesNotMatch(up, /\b(?<!gen_)random\s*\(/, 'no random rewards');
  for (const name of ['chore_complete', 'chore_claim', 'chore_release', 'chore_board']) assert.match(down, new RegExp(`drop function if exists public\\.${name}`));
  assert.match(down, /drop table if exists public\.chore_items/);
  assert.match(down, /check \(reason = 'couple_quest'\)/);
});

test('no pet, reward-pool or random wording leaks into chore UI, copy or SQL', () => {
  const files = [
    'lib/chores/board.ts', 'lib/chores/week.ts', 'components/chores/ChoreBoardView.tsx', 'components/chores/useChoreBoard.ts',
    'app/(app)/chores/page.tsx', 'app/chores.css', 'supabase/migrations/20261211220000_chore_board.sql',
  ];
  for (const file of files) {
    const text = read(file);
    assert.doesNotMatch(text, /\b(cat|cats|kitten|kittens|pet|pets|treat|treats|meow|litter|loot|gamble|bet)\b/i, file);
  }
});

test('both people can reach the board from More and Together', () => {
  assert.match(read('app/(app)/more/page.tsx'), /href="\/chores"/);
  assert.match(read('app/(app)/companion/page.tsx'), /href="\/chores"/);
});
