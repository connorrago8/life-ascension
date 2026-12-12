import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { joinRounds } from '../lib/golf/types.ts';
import { coursePassport, differential, golfBadges, handicapEstimate, personalBestIds, seasonStats, skillLevels } from '../lib/golf/stats.ts';
import { blankForm, buildRoundPayload, formTotal, golfToday, resizeHoles } from '../lib/golf/form.ts';
import { emptyScorecardDraft, parseScorecard, sanitizeScorecardDraft, scorecardParser, stubScorecardParser } from '../lib/golf/scorecard.ts';

const read = (path) => readFileSync(new URL('../' + path, import.meta.url), 'utf8');

function round(id, date, holes, opts = {}) {
  const scores = holes ?? null;
  return {
    id, status: 'saved', source: 'manual', entry_mode: scores ? 'holes' : 'total', played_on: date, course_name: opts.course ?? 'Lost Marsh',
    tees: null, course_rating: opts.rating ?? null, slope: opts.slope ?? null, holes: opts.nine ? 9 : 18,
    total_score: scores ? scores.reduce((a, h) => a + h.strokes, 0) : opts.total, photo_path: null, draft: null, xp_awarded: 15,
    hole_scores: scores ?? [],
  };
}
const hole = (n, par, strokes, extra = {}) => ({ hole_no: n, par, strokes, fairway_hit: par > 3 ? (extra.fir ?? false) : null, gir: extra.gir ?? false, putts: extra.putts ?? 2, penalties: 0 });
const pars = [4, 4, 3, 5, 4, 4, 3, 4, 5, 4, 4, 3, 5, 4, 4, 3, 4, 5];

test('season stats: averages, FIR, GIR, putts and par splits come only from real holes', () => {
  const a = round('a', '2026-06-01', pars.map((p, i) => hole(i + 1, p, p + 1, { fir: i % 2 === 0, gir: i < 6, putts: 2 })));
  const b = round('b', '2026-07-04', null, { total: 88 });
  const nine = round('c', '2026-07-10', pars.slice(0, 9).map((p, i) => hole(i + 1, p, p, { gir: true, putts: 2 })), { nine: true });
  const s = seasonStats([a, b, nine], 2026);
  assert.equal(s.rounds, 3);
  assert.equal(a.total_score, 90);
  assert.equal(s.scoringAverage, Math.round(((90 + 88 + 36 * 2) / 3) * 10) / 10);
  assert.equal(s.best18.score, 88);
  assert.equal(s.best9.score, 36);
  assert.ok(s.firPct > 0 && s.firPct < 100);
  assert.equal(s.parAverages[3] !== null, true);
  assert.equal(s.puttsPerRound, 36);
  assert.deepEqual(s.monthly.map((m) => m.month), ['2026-06', '2026-07']);
  assert.equal(seasonStats([a], 2027).rounds, 0);
  assert.equal(seasonStats([a], 2027).firPct, null);
});

test('drafts never count toward stats, badges or skills', () => {
  const d = { ...round('d', '2026-06-01', pars.map((p, i) => hole(i + 1, p, p - 1))), status: 'draft' };
  assert.equal(seasonStats([d], 2026).rounds, 0);
  assert.equal(golfBadges([d]).filter((x) => x.earned).length, 0);
});

test('badges: birdie, eagle, break 90/85/80, bogey-free nine and 3-putt-free', () => {
  const holes = pars.map((p, i) => hole(i + 1, p, i === 0 ? p - 2 : i === 1 ? p - 1 : p, { putts: 2 }));
  const r = round('r', '2026-08-01', holes);
  const earned = Object.fromEntries(golfBadges([r]).map((b) => [b.key, b.earned]));
  assert.equal(earned.first_birdie, true);
  assert.equal(earned.first_eagle, true);
  assert.equal(earned.break_80, true);
  assert.equal(earned.bogey_free_nine, true);
  assert.equal(earned.three_putt_free, true);
  assert.equal(earned.season_rounds_2027, false);
  const ok90 = Object.fromEntries(golfBadges([round('t', '2026-08-01', null, { total: 89 })]).map((b) => [b.key, b.earned]));
  assert.equal(ok90.break_90, true);
  assert.equal(ok90.break_85, false);
  assert.equal(ok90.first_birdie, false);
});

test('2027 goals: 25 rounds and 5 new courses (course passport)', () => {
  const rs = Array.from({ length: 25 }, (_, i) => round('s' + i, '2027-0' + (1 + (i % 9)) + '-1' + (i % 9), null, { total: 95, course: 'Course ' + (i % 6) }));
  const before = round('old', '2026-05-01', null, { total: 95, course: 'course 0' });
  const b = Object.fromEntries(golfBadges([before, ...rs]).map((x) => [x.key, x]));
  assert.equal(b.season_rounds_2027.earned, true);
  assert.equal(b.new_courses_2027.earned, true);
  assert.equal(b.new_courses_2027.progress, '5 / 5');
  assert.equal(coursePassport([before, ...rs]).length, 6);
});

test('personal bests are marked in date order, per 9 and 18', () => {
  const rs = [round('1', '2026-01-02', null, { total: 95 }), round('2', '2026-02-02', null, { total: 97 }), round('3', '2026-03-02', null, { total: 91 })];
  assert.deepEqual(personalBestIds(rs), ['1', '3']);
});

test('handicap estimate needs rating + slope on 3 18-hole rounds and is only an estimate', () => {
  const rs = [90, 92, 88].map((t, i) => round('h' + i, '2026-0' + (i + 1) + '-01', null, { total: t, rating: 71, slope: 113 }));
  assert.equal(differential(rs[0]), 19);
  assert.equal(handicapEstimate(rs.slice(0, 2)).value, null);
  assert.equal(handicapEstimate(rs).value, 15);
  assert.match(read('app/(app)/golf/page.tsx'), /Not an official GHIN handicap/);
});

test('skill levels rise from real stats and stay at 1 with no data', () => {
  assert.deepEqual(skillLevels([]).map((s) => s.level), [1, 1, 1, 1]);
  const good = round('g', '2026-06-01', pars.map((p, i) => hole(i + 1, p, p, { fir: true, gir: true, putts: 1 })));
  const lv = Object.fromEntries(skillLevels([good]).map((s) => [s.key, s.level]));
  assert.equal(lv.driving, 10);
  assert.equal(lv.irons, 10);
  assert.equal(lv.putting, 10);
  assert.equal(lv.short_game, 1, 'no missed greens means no scrambling data');
});

test('round form validates like the server and builds the payload', () => {
  const today = '2026-12-11';
  const f = { ...blankForm(today), courseName: 'Lost Marsh' };
  assert.equal(buildRoundPayload(f, today).ok, false);
  const filled = { ...f, holeInputs: f.holeInputs.map((h, i) => ({ ...h, par: String(pars[i]), strokes: String(pars[i] + 1), fairway: 'hit', putts: '2' })) };
  const built = buildRoundPayload(filled, today);
  assert.equal(built.ok, true);
  assert.equal(built.payload.hole_scores.length, 18);
  assert.equal(built.payload.hole_scores[2].fairway_hit, null, 'par 3 never has a fairway');
  assert.equal(formTotal(filled), 90);
  assert.equal(buildRoundPayload({ ...filled, playedOn: '2026-12-12' }, today).ok, false);
  assert.equal(buildRoundPayload({ ...filled, slope: '200' }, today).ok, false);
  const total = buildRoundPayload({ ...f, entryMode: 'total', totalScore: '92' }, today);
  assert.equal(total.ok && total.payload.total_score, 92);
  assert.equal(resizeHoles(filled, 9).holeInputs.length, 9);
  assert.equal(golfToday(new Date('2026-12-12T10:30:00Z')), '2026-12-11', '4:30 AM Chicago is still the previous game day');
  assert.equal(golfToday(new Date('2026-12-12T11:30:00Z')), '2026-12-12');
});

test('scorecard parsing is a stub that never invents scores', async () => {
  assert.equal(scorecardParser(undefined).name, 'stub');
  assert.equal(scorecardParser('nope'), stubScorecardParser);
  const r = await parseScorecard({ bytes: new Uint8Array([1]), type: 'image/jpeg' });
  assert.equal(r.status, 'unavailable');
  assert.ok(r.draft.hole_scores.every((h) => h.par === null && h.strokes === null && h.putts === null));
  const s = sanitizeScorecardDraft({ holes: 9, course_name: ' X ', hole_scores: [{ par: 9, strokes: 4, putts: 7 }] });
  assert.equal(s.hole_scores.length, 9);
  assert.deepEqual(s.hole_scores[0], { par: null, strokes: 4, putts: null });
  assert.equal(s.course_name, 'X');
  const broken = await parseScorecard({ bytes: new Uint8Array(), type: 'image/jpeg' }, { name: 'x', parse: async () => { throw new Error('boom'); } });
  assert.equal(broken.status, 'failed');
  assert.deepEqual(broken.draft, emptyScorecardDraft(18));
});

test('joinRounds keeps holes with their own round', () => {
  const rows = joinRounds([{ id: 'a', status: 'saved', holes: 18, total_score: 80, played_on: '2026-01-01' }], [{ round_id: 'a', hole_no: 2, par: 4, strokes: 4 }, { round_id: 'zz', hole_no: 1, par: 4, strokes: 4 }]);
  assert.equal(rows[0].hole_scores.length, 1);
});

test('migration: owner-only RLS, no client writes, XP once per round, private bucket, rollback present', () => {
  const sql = read('supabase/migrations/202612110080_golf_mode.sql');
  for (const t of ['golf_rounds', 'golf_holes']) {
    assert.match(sql, new RegExp('alter table public.' + t + ' force row level security'));
    assert.match(sql, new RegExp('revoke all on public.' + t + ' from public, anon, authenticated'));
    assert.match(sql, new RegExp('grant select on public.' + t + ' to authenticated'));
    assert.doesNotMatch(sql, new RegExp('grant (insert|update|delete)[^;]*public.' + t));
  }
  assert.match(sql, /using \(\(select auth\.uid\(\)\) = owner_id\)/);
  assert.match(sql, /if not v_found or v_existing\.xp_awarded = 0 then/);
  assert.match(sql, /finance_caller_is_companion\(\)/);
  assert.match(sql, /'golf-scorecards', 'golf-scorecards', false/);
  assert.doesNotMatch(sql, /amount\s*=\s*-|xp_awarded\s*-\s*/);
  const down = read('supabase/rollbacks/202612110080_golf_mode_down.sql');
  assert.match(down, /drop table if exists public.golf_rounds/);
  assert.match(down, /drop function if exists public.golf_save_round\(jsonb\)/);
});

test('golf is reachable from Character and More, and hidden from the companion UI', () => {
  assert.match(read('app/(app)/character/page.tsx'), /href="\/golf"/);
  assert.match(read('app/(app)/more/page.tsx'), /href: '\/golf'/);
  assert.match(read('lib/companionAccess.ts'), /'\/golf'/);
});
