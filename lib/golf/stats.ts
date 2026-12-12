import {
  GOLF_BREAK_SCORES, GOLF_DIFFERENTIAL_TABLE, GOLF_SEASON_GOAL_YEAR, GOLF_SEASON_NEW_COURSES_GOAL, GOLF_SEASON_ROUNDS_GOAL,
  GOLF_SKILLS, GOLF_SKILL_MIN_SAMPLE, GOLF_SKILL_WINDOW_ROUNDS, type GolfSkillKey,
} from './config.ts';
import type { GolfHole, GolfRound } from './types.ts';

/** Pure golf math. Only saved rounds count. Nothing here invents data: missing stats stay null. */

export const savedRounds = (rounds: readonly GolfRound[]) =>
  rounds.filter((r) => r.status === 'saved' && r.played_on && r.total_score !== null)
    .sort((a, b) => (a.played_on! < b.played_on! ? -1 : a.played_on! > b.played_on! ? 1 : a.id < b.id ? -1 : 1));

export const seasonOf = (r: GolfRound) => Number((r.played_on ?? '0').slice(0, 4));
export const courseKey = (name: string | null) => (name ?? '').trim().toLowerCase().replace(/\s+/g, ' ');

/** 9-hole rounds count double so 9s and 18s share one scale. */
export const eighteenEquivalent = (r: GolfRound) => (r.total_score ?? 0) * (r.holes === 9 ? 2 : 1);

const round1 = (n: number) => Math.round(n * 10) / 10;
const pct = (hit: number, of: number) => (of > 0 ? round1((hit / of) * 100) : null);
const mean = (xs: number[]) => (xs.length ? round1(xs.reduce((a, b) => a + b, 0) / xs.length) : null);

const fullHoles = (r: GolfRound) => r.entry_mode === 'holes' && r.hole_scores.length === r.holes;

export type HoleTotals = {
  fairways: number; fairwayChances: number; greens: number; greenChances: number;
  missedGreens: number; scrambles: number; putts: number; puttHoles: number; onePutts: number; threePutts: number;
};

export function holeTotals(holes: readonly GolfHole[]): HoleTotals {
  const t: HoleTotals = { fairways: 0, fairwayChances: 0, greens: 0, greenChances: 0, missedGreens: 0, scrambles: 0, putts: 0, puttHoles: 0, onePutts: 0, threePutts: 0 };
  for (const h of holes) {
    if (h.par >= 4 && h.fairway_hit !== null) { t.fairwayChances += 1; if (h.fairway_hit) t.fairways += 1; }
    if (h.gir !== null) {
      t.greenChances += 1;
      if (h.gir) t.greens += 1;
      else { t.missedGreens += 1; if (h.strokes <= h.par) t.scrambles += 1; }
    }
    if (h.putts !== null) {
      t.puttHoles += 1; t.putts += h.putts;
      if (h.putts === 1) t.onePutts += 1;
      if (h.putts >= 3) t.threePutts += 1;
    }
  }
  return t;
}

export type MonthPoint = { month: string; rounds: number; average: number };
export type SeasonStats = {
  season: number;
  rounds: number;
  scoringAverage: number | null;
  best18: { score: number; course: string; date: string } | null;
  best9: { score: number; course: string; date: string } | null;
  firPct: number | null;
  girPct: number | null;
  puttsPerRound: number | null;
  scramblePct: number | null;
  parAverages: Record<3 | 4 | 5, number | null>;
  monthly: MonthPoint[];
  personalBestIds: string[];
  handicapEstimate: number | null;
  differentialCount: number;
};

/** Score differential for one 18-hole round: (113 / slope) x (gross - rating). Estimate only. */
export function differential(r: GolfRound): number | null {
  if (r.holes !== 18 || r.course_rating === null || r.slope === null || r.total_score === null) return null;
  return round1((113 / r.slope) * (r.total_score - r.course_rating));
}

/** Handicap-style estimate from the most recent 20 differentials. Not an official GHIN index. */
export function handicapEstimate(rounds: readonly GolfRound[]): { value: number | null; count: number } {
  const diffs = savedRounds(rounds).map(differential).filter((d): d is number => d !== null).slice(-20);
  const row = GOLF_DIFFERENTIAL_TABLE[diffs.length];
  if (!row) return { value: null, count: diffs.length };
  const lowest = [...diffs].sort((a, b) => a - b).slice(0, row.use);
  return { value: round1(lowest.reduce((a, b) => a + b, 0) / lowest.length + row.adjust), count: diffs.length };
}

/** Rounds that set a new personal best (18-hole equivalent) at the time they were played, across all seasons. */
export function personalBestIds(rounds: readonly GolfRound[]): string[] {
  const ids: string[] = [];
  const best = { 9: Infinity, 18: Infinity };
  for (const r of savedRounds(rounds)) {
    const s = r.total_score!;
    if (s < best[r.holes]) { best[r.holes] = s; ids.push(r.id); }
  }
  return ids;
}

export function seasonStats(all: readonly GolfRound[], season: number): SeasonStats {
  const rounds = savedRounds(all).filter((r) => seasonOf(r) === season);
  const holes = rounds.filter(fullHoles).flatMap((r) => r.hole_scores);
  const t = holeTotals(holes);
  const pick = (n: 9 | 18) => rounds.filter((r) => r.holes === n)
    .reduce<GolfRound | null>((b, r) => (!b || r.total_score! < b.total_score! ? r : b), null);
  const asBest = (r: GolfRound | null) => (r ? { score: r.total_score!, course: r.course_name ?? '', date: r.played_on! } : null);
  const puttRounds = rounds.filter((r) => fullHoles(r) && r.hole_scores.every((h) => h.putts !== null));
  const parAvg = (p: number) => mean(holes.filter((h) => h.par === p).map((h) => h.strokes));
  const months = new Map<string, number[]>();
  for (const r of rounds) {
    const key = r.played_on!.slice(0, 7);
    months.set(key, [...(months.get(key) ?? []), eighteenEquivalent(r)]);
  }
  const pbs = new Set(personalBestIds(all));
  const hc = handicapEstimate(all);
  return {
    season,
    rounds: rounds.length,
    scoringAverage: mean(rounds.map(eighteenEquivalent)),
    best18: asBest(pick(18)),
    best9: asBest(pick(9)),
    firPct: pct(t.fairways, t.fairwayChances),
    girPct: pct(t.greens, t.greenChances),
    puttsPerRound: mean(puttRounds.map((r) => r.hole_scores.reduce((a, h) => a + (h.putts ?? 0), 0) * (r.holes === 9 ? 2 : 1))),
    scramblePct: pct(t.scrambles, t.missedGreens),
    parAverages: { 3: parAvg(3), 4: parAvg(4), 5: parAvg(5) },
    monthly: [...months.entries()].sort().map(([month, xs]) => ({ month, rounds: xs.length, average: mean(xs)! })),
    personalBestIds: rounds.filter((r) => pbs.has(r.id)).map((r) => r.id),
    handicapEstimate: hc.value,
    differentialCount: hc.count,
  };
}

export function seasonsWithRounds(all: readonly GolfRound[], current: number): number[] {
  const set = new Set<number>([current, GOLF_SEASON_GOAL_YEAR]);
  for (const r of savedRounds(all)) set.add(seasonOf(r));
  return [...set].filter((y) => y <= Math.max(current, GOLF_SEASON_GOAL_YEAR)).sort((a, b) => b - a);
}

export type SkillLevel = { key: GolfSkillKey; name: string; stat: string; value: number | null; level: number; sample: number; next: number | null; unit: string };

/** Skill levels 1-10 from real stats over the most recent rounds. Too little data stays at level 1. */
export function skillLevels(all: readonly GolfRound[]): SkillLevel[] {
  const recent = savedRounds(all).filter(fullHoles).slice(-GOLF_SKILL_WINDOW_ROUNDS);
  const holes = recent.flatMap((r) => r.hole_scores);
  const t = holeTotals(holes);
  const values: Record<GolfSkillKey, { value: number | null; sample: number }> = {
    driving: { value: pct(t.fairways, t.fairwayChances), sample: t.fairwayChances },
    irons: { value: pct(t.greens, t.greenChances), sample: t.greenChances },
    short_game: { value: pct(t.scrambles, t.missedGreens), sample: t.missedGreens },
    putting: { value: t.puttHoles ? round1((t.putts / t.puttHoles) * 18) : null, sample: t.puttHoles },
  };
  return GOLF_SKILLS.map((s) => {
    const { value, sample } = values[s.key];
    let level = 1;
    if (value !== null && sample >= GOLF_SKILL_MIN_SAMPLE) {
      for (const th of s.thresholds) { if (s.higherIsBetter ? value >= th : value <= th) level += 1; else break; }
    }
    const next = level - 1 < s.thresholds.length ? s.thresholds[level - 1] : null;
    return { key: s.key, name: s.name, stat: s.stat, value, level, sample, next, unit: s.unit };
  });
}

export type Badge = { key: string; name: string; detail: string; earned: boolean; earnedOn: string | null; progress?: string };

export type PassportStamp = { course: string; firstPlayed: string; rounds: number };

export function coursePassport(all: readonly GolfRound[]): PassportStamp[] {
  const map = new Map<string, PassportStamp>();
  for (const r of savedRounds(all)) {
    const k = courseKey(r.course_name);
    const stamp = map.get(k);
    if (stamp) stamp.rounds += 1;
    else map.set(k, { course: (r.course_name ?? '').trim(), firstPlayed: r.played_on!, rounds: 1 });
  }
  return [...map.values()];
}

/** Badges are earned from saved rounds only. Lifetime badges plus the season goals for GOLF_SEASON_GOAL_YEAR. */
export function golfBadges(all: readonly GolfRound[], goalYear = GOLF_SEASON_GOAL_YEAR): Badge[] {
  const rounds = savedRounds(all);
  const firstWhere = (test: (r: GolfRound) => boolean) => rounds.find(test)?.played_on ?? null;
  const anyHole = (test: (h: GolfHole) => boolean) => (r: GolfRound) => r.entry_mode === 'holes' && r.hole_scores.some(test);
  const bogeyFreeNine = (r: GolfRound) => {
    if (!fullHoles(r)) return false;
    const nines = r.holes === 9 ? [r.hole_scores] : [r.hole_scores.slice(0, 9), r.hole_scores.slice(9, 18)];
    return nines.some((n) => n.length === 9 && n.every((h) => h.strokes <= h.par));
  };
  const threePuttFree = (r: GolfRound) => r.holes === 18 && fullHoles(r) && r.hole_scores.every((h) => h.putts !== null && h.putts < 3);
  const out: Badge[] = [
    { key: 'first_birdie', name: 'First Birdie', detail: 'One under par on a hole', earned: false, earnedOn: firstWhere(anyHole((h) => h.strokes === h.par - 1)) },
    { key: 'first_eagle', name: 'First Eagle', detail: 'Two (or more) under par on a hole', earned: false, earnedOn: firstWhere(anyHole((h) => h.strokes <= h.par - 2)) },
    ...GOLF_BREAK_SCORES.map((n) => ({ key: 'break_' + n, name: 'Break ' + n, detail: '18-hole score under ' + n, earned: false,
      earnedOn: firstWhere((r) => r.holes === 18 && r.total_score! < n) })),
    { key: 'bogey_free_nine', name: 'Bogey-Free Nine', detail: 'Par or better on every hole of a nine', earned: false, earnedOn: firstWhere(bogeyFreeNine) },
    { key: 'three_putt_free', name: '3-Putt-Free Round', detail: '18 holes, every putt logged, no 3-putts', earned: false, earnedOn: firstWhere(threePuttFree) },
  ];
  const season = rounds.filter((r) => seasonOf(r) === goalYear);
  const roundsGoal = season[GOLF_SEASON_ROUNDS_GOAL - 1]?.played_on ?? null;
  out.push({ key: 'season_rounds_' + goalYear, name: GOLF_SEASON_ROUNDS_GOAL + ' Rounds in ' + goalYear, detail: 'Play ' + GOLF_SEASON_ROUNDS_GOAL + ' rounds in the ' + goalYear + ' season',
    earned: false, earnedOn: roundsGoal, progress: Math.min(season.length, GOLF_SEASON_ROUNDS_GOAL) + ' / ' + GOLF_SEASON_ROUNDS_GOAL });
  const seenBefore = new Set(rounds.filter((r) => seasonOf(r) < goalYear).map((r) => courseKey(r.course_name)));
  const fresh: string[] = [];
  let freshOn: string | null = null;
  for (const r of season) {
    const k = courseKey(r.course_name);
    if (seenBefore.has(k) || fresh.includes(k)) continue;
    fresh.push(k);
    if (fresh.length === GOLF_SEASON_NEW_COURSES_GOAL) freshOn = r.played_on;
  }
  out.push({ key: 'new_courses_' + goalYear, name: 'Course Passport ' + goalYear, detail: 'Play ' + GOLF_SEASON_NEW_COURSES_GOAL + ' courses new to you in ' + goalYear,
    earned: false, earnedOn: freshOn, progress: Math.min(fresh.length, GOLF_SEASON_NEW_COURSES_GOAL) + ' / ' + GOLF_SEASON_NEW_COURSES_GOAL });
  return out.map((b) => ({ ...b, earned: b.earnedOn !== null }));
}
