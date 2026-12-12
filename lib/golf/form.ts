import type { GolfRound } from './types.ts';

/** Round form state (strings, as typed) and the payload golf_save_round() accepts. */

export type HoleInput = { par: string; strokes: string; fairway: '' | 'hit' | 'miss'; gir: '' | 'hit' | 'miss'; putts: string; penalties: string };
export type RoundForm = {
  id: string | null;
  entryMode: 'holes' | 'total';
  holes: 9 | 18;
  playedOn: string;
  courseName: string;
  tees: string;
  rating: string;
  slope: string;
  totalScore: string;
  holeInputs: HoleInput[];
};

export const blankHole = (par = '4'): HoleInput => ({ par, strokes: '', fairway: '', gir: '', putts: '', penalties: '' });

export function blankForm(today: string, holes: 9 | 18 = 18): RoundForm {
  return { id: null, entryMode: 'holes', holes, playedOn: today, courseName: '', tees: '', rating: '', slope: '', totalScore: '', holeInputs: Array.from({ length: holes }, () => blankHole()) };
}

/** Change 9 <-> 18 while keeping whatever was typed in the holes that stay. */
export function resizeHoles(form: RoundForm, holes: 9 | 18): RoundForm {
  const holeInputs = Array.from({ length: holes }, (_, i) => form.holeInputs[i] ?? blankHole());
  return { ...form, holes, holeInputs };
}

const s = (v: unknown) => (v === null || v === undefined ? '' : String(v));
const yn = (v: unknown): '' | 'hit' | 'miss' => (v === true ? 'hit' : v === false ? 'miss' : '');

/** Load a saved round, or a photo draft (whose fields come only from the parser; blanks stay blank). */
export function formFromRound(round: GolfRound, today: string): RoundForm {
  if (round.status === 'draft') {
    const d = (round.draft ?? {}) as Record<string, unknown>;
    const holes: 9 | 18 = round.holes;
    const list = Array.isArray(d.hole_scores) ? d.hole_scores as Record<string, unknown>[] : [];
    return {
      ...blankForm(typeof d.played_on === 'string' ? d.played_on : today, holes),
      id: round.id,
      courseName: s(d.course_name), tees: s(d.tees),
      holeInputs: Array.from({ length: holes }, (_, i) => ({ ...blankHole(s(list[i]?.par) || '4'), strokes: s(list[i]?.strokes), putts: s(list[i]?.putts) })),
    };
  }
  return {
    id: round.id, entryMode: round.entry_mode, holes: round.holes, playedOn: round.played_on ?? today,
    courseName: round.course_name ?? '', tees: round.tees ?? '', rating: s(round.course_rating), slope: s(round.slope),
    totalScore: s(round.total_score),
    holeInputs: round.entry_mode === 'holes' && round.hole_scores.length === round.holes
      ? round.hole_scores.map((h) => ({ par: s(h.par), strokes: s(h.strokes), fairway: yn(h.fairway_hit), gir: yn(h.gir), putts: s(h.putts), penalties: h.penalties ? s(h.penalties) : '' }))
      : Array.from({ length: round.holes }, () => blankHole()),
  };
}

const int = (v: string) => (/^\d+$/.test(v.trim()) ? Number(v.trim()) : null);

export function formTotal(form: RoundForm): number | null {
  if (form.entryMode === 'total') return int(form.totalScore);
  let sum = 0;
  for (const h of form.holeInputs) { const n = int(h.strokes); if (n === null) return null; sum += n; }
  return sum;
}

/** Check the form the same way the server will, and build the RPC payload. */
export function buildRoundPayload(form: RoundForm, today: string): { ok: true; payload: Record<string, unknown> } | { ok: false; error: string } {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(form.playedOn) || form.playedOn > today) return { ok: false, error: 'Choose the date you played (not in the future).' };
  const course = form.courseName.trim();
  if (!course || course.length > 120) return { ok: false, error: 'Enter a course name.' };
  if (form.tees.trim().length > 40) return { ok: false, error: 'Tees name is too long.' };
  const rating = form.rating.trim() ? Number(form.rating) : null;
  if (rating !== null && !(rating >= 25 && rating <= 85)) return { ok: false, error: 'Course rating should be between 25 and 85.' };
  const slope = form.slope.trim() ? int(form.slope) : null;
  if (form.slope.trim() && (slope === null || slope < 55 || slope > 155)) return { ok: false, error: 'Slope should be between 55 and 155.' };
  const base = { id: form.id, holes: form.holes, entry_mode: form.entryMode, played_on: form.playedOn, course_name: course, tees: form.tees.trim() || null, course_rating: rating, slope };
  if (form.entryMode === 'total') {
    const total = int(form.totalScore);
    const [lo, hi] = form.holes === 9 ? [18, 150] : [36, 250];
    if (total === null || total < lo || total > hi) return { ok: false, error: 'Enter a total score that fits ' + form.holes + ' holes.' };
    return { ok: true, payload: { ...base, total_score: total } };
  }
  const hole_scores = [];
  for (let i = 0; i < form.holes; i += 1) {
    const h = form.holeInputs[i] ?? blankHole();
    const n = i + 1;
    const par = int(h.par);
    const strokes = int(h.strokes);
    const putts = h.putts.trim() ? int(h.putts) : null;
    const penalties = h.penalties.trim() ? int(h.penalties) : 0;
    if (par === null || par < 3 || par > 6) return { ok: false, error: 'Hole ' + n + ': par must be 3 to 6.' };
    if (strokes === null || strokes < 1 || strokes > 20) return { ok: false, error: 'Hole ' + n + ': enter a score from 1 to 20.' };
    if (h.putts.trim() && (putts === null || putts > 10 || putts > strokes)) return { ok: false, error: 'Hole ' + n + ': putts must fit inside the score.' };
    if (penalties === null || penalties > 10) return { ok: false, error: 'Hole ' + n + ': penalties must be 0 to 10.' };
    hole_scores.push({
      par, strokes, putts, penalties,
      fairway_hit: par === 3 || !h.fairway ? null : h.fairway === 'hit',
      gir: h.gir ? h.gir === 'hit' : null,
    });
  }
  return { ok: true, payload: { ...base, hole_scores } };
}

/** Today's game day in Chicago (5 AM boundary), as YYYY-MM-DD. */
export function golfToday(now = new Date()): string {
  const shifted = new Date(now.getTime() - 5 * 60 * 60 * 1000);
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Chicago', year: 'numeric', month: '2-digit', day: '2-digit' }).format(shifted);
}
