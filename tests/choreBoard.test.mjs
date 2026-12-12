/** Weekly chore co-op board. The live database behavior is in tests/sql/chore_board_smoke.sql. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { choreWeek, isLiveWeek, localFiveAm, resetCountdown } from '../lib/chores/week.ts';
import {
  burstLevel, choreState, completeMessage, defaultRoom, frequencyLabel, groupByArea, lastWeekLine, parseBoard, parseComplete,
  partnerName, personOf, progressPercent, recapLine, roomStats, streakLabel, undoMessage, whoLabel,
} from '../lib/chores/board.ts';
import { burstParticles } from '../lib/chores/burst.ts';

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
    'lib/chores/burst.ts', 'components/chores/Burst.tsx', 'components/chores/ChoreRow.tsx', 'components/chores/ProgressRing.tsx',
    'components/chores/RoomArt.tsx', 'components/chores/RoomMap.tsx', 'supabase/migrations/20261211223000_chore_board_round2.sql',
    'docs/chore-board.md',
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

const raw2 = (items, extra = {}) => raw(items, {
  room_clear_xp: 3, tag_team_xp: 2, streak: { weeks: 2, this_week_cleared: false },
  tag_team: { me_today: true, partner_today: false, paid_me: false },
  last_week: { total: 20, my_done: 9, partner_done: 11, cleared: false }, ...extra,
});

test('round 2 board fields parse, with safe defaults when the server omits them', () => {
  const board = parseBoard(raw2([item('a', { done_by: THEM, done_at: 'x', thanked_by_me: true, can_undo: true })]));
  assert.equal(board.roomClearXp, 3);
  assert.equal(board.tagTeamXp, 2);
  assert.equal(board.streakWeeks, 2);
  assert.equal(board.tagTeam.meToday, true);
  assert.equal(board.items[0].thankedByMe, true);
  assert.equal(board.items[0].canUndo, true);
  assert.equal(board.items[0].thankedMe, false);
  const old = parseBoard(raw([item('a')]));
  assert.equal(old.streakWeeks, 0);
  assert.equal(old.tagTeam.paidMe, false);
  assert.equal(old.items[0].canUndo, false);
});

test('room stats color each pip by person and flag a cleared room', () => {
  const board = parseBoard(raw2([
    item('a', { done_by: ME, done_at: 'x' }), item('b', { done_by: THEM, done_at: 'x' }),
    item('c', { area: 'Bedroom', done_by: ME, done_at: 'x' }), item('d', { area: 'Bedroom' }),
  ]));
  assert.equal(personOf(ME, board), 'connor');
  assert.equal(personOf(THEM, board), 'izzy');
  assert.equal(personOf(null, board), null);
  const rooms = roomStats(board.items, board);
  assert.deepEqual(rooms.map((r) => [r.area, r.cleared, r.pips]), [['Kitchen', true, ['connor', 'izzy']], ['Bedroom', false, ['connor', null]]]);
  assert.equal(defaultRoom(rooms), 'Bedroom');
  const izzy = { me: THEM, role: 'companion' };
  assert.equal(personOf(THEM, izzy), 'izzy');
  assert.equal(personOf(ME, izzy), 'connor');
});

test('recap and streak copy are friendly: both names, no winner or loser', () => {
  assert.equal(recapLine({ role: 'adventurer', myDone: 6, partnerDone: 7, total: 20 }), 'Connor did 6, Izzy did 7');
  assert.equal(recapLine({ role: 'companion', myDone: 7, partnerDone: 6, total: 20 }), 'Connor did 6, Izzy did 7');
  assert.match(lastWeekLine(parseBoard(raw2([item('a')]))), /Connor 9, Izzy 11/);
  assert.equal(lastWeekLine({ role: 'adventurer', lastWeek: { total: 0, myDone: 0, partnerDone: 0, cleared: false } }), null);
  assert.match(streakLabel(0, false), /start a streak/);
  assert.equal(streakLabel(1, true), '1 week cleared');
  assert.match(streakLabel(3, false), /3 weeks in a row/);
  for (const text of [recapLine({ role: 'adventurer', myDone: 1, partnerDone: 9, total: 20 }), streakLabel(0, false), undoMessage(5)]) {
    assert.doesNotMatch(text, /\b(win|wins|won|lose|lost|loser|winner|behind|ahead|rank|beat)\b/i);
  }
});

test('complete and undo messages show own XP only, with no negative numbers', () => {
  const both = parseComplete({ ok: true, xp_awarded: 5, bonus_xp: 0, room_xp: 3, tag_xp: 2, room_cleared: 'Kitchen', tag_team: true, cleared: false });
  assert.match(completeMessage(both), /\+5 XP/);
  assert.match(completeMessage(both), /\+3 XP/);
  assert.match(completeMessage(both), /\+2 XP/);
  assert.equal(burstLevel(both), 'room');
  assert.equal(burstLevel(parseComplete({ ok: true, xp_awarded: 5, cleared: true, bonus_xp: 15 })), 'board');
  assert.equal(burstLevel(parseComplete({ ok: true, xp_awarded: 5 })), 'sparkle');
  assert.equal(burstLevel(parseComplete({ ok: true, already: true })), null);
  assert.doesNotMatch(undoMessage(8), /-\d/);
  assert.match(undoMessage(0), /Undone/);
});

test('the celebration is deterministic and never draws a random number', () => {
  assert.deepEqual(burstParticles('room'), burstParticles('room'));
  assert.ok(burstParticles('sparkle').length < burstParticles('room').length);
  assert.ok(burstParticles('room').length < burstParticles('board').length);
  assert.doesNotMatch(read('lib/chores/burst.ts') + read('components/chores/Burst.tsx'), /Math\.random|crypto\.getRandom/);
});

test('motion respects prefers-reduced-motion in both CSS and script', () => {
  assert.match(read('app/chores.css'), /@media \(prefers-reduced-motion: reduce\)[\s\S]*animation: none !important/);
  assert.match(read('lib/chores/burst.ts'), /prefers-reduced-motion: reduce/);
  assert.match(read('components/chores/Burst.tsx'), /prefersReducedMotion\(\)/);
});

test('round 2 SQL: tunable bonuses, one pay per event, personal ledgers, own-undo only, and a rollback', () => {
  const up = read('supabase/migrations/20261211223000_chore_board_round2.sql');
  const down = read('supabase/rollbacks/20261211223000_chore_board_round2_down.sql');
  for (const col of ['room_clear_xp', 'tag_team_xp', 'undo_window_days']) assert.match(up, new RegExp(col));
  assert.match(up, /room_clear_xp integer not null default 3 check \(room_clear_xp between 0 and 50\)/);
  assert.match(up, /tag_team_xp integer not null default 2 check \(tag_team_xp between 0 and 50\)/);
  for (const idx of ['chore_events_done_once', 'chore_events_room_once', 'chore_events_tag_once', 'chore_events_board_once']) {
    assert.match(up, new RegExp(`unique index ${idx}[^;]*?reversed_at is null`));
  }
  assert.match(up, /alter table public\.chore_events force row level security/);
  assert.match(up, /alter table public\.chore_thanks force row level security/);
  assert.doesNotMatch(up, /grant (insert|update|delete)/i);
  assert.doesNotMatch(up, /xp[^;\n]*-\s*\d/i);
  assert.doesNotMatch(up, /\b(?<!gen_)random\s*\(/);
  // Undo: only the doer, only this caller's own events.
  assert.match(up, /done_by <> u/);
  assert.match(up, /e\.user_id = u/);
  for (const name of ['chore_undo', 'chore_thank']) assert.match(down, new RegExp(`drop function if exists public\\.${name}`));
  assert.match(down, /drop table if exists public\.chore_events/);
  assert.match(down, /drop table if exists public\.chore_thanks/);
  assert.match(down, /drop column if exists room_clear_xp/);
});
