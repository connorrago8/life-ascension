/** Golf mode shapes. Rows mirror public.golf_rounds / public.golf_holes (owner-only, RLS). */

export type GolfHole = {
  hole_no: number;
  par: number;
  strokes: number;
  fairway_hit: boolean | null;
  gir: boolean | null;
  putts: number | null;
  penalties: number;
};

export type GolfRound = {
  id: string;
  status: 'draft' | 'saved';
  source: 'manual' | 'photo';
  entry_mode: 'holes' | 'total';
  played_on: string | null;
  course_name: string | null;
  tees: string | null;
  course_rating: number | null;
  slope: number | null;
  holes: 9 | 18;
  total_score: number | null;
  photo_path: string | null;
  draft: Record<string, unknown> | null;
  xp_awarded: number;
  hole_scores: GolfHole[];
};

export const GOLF_ROUND_COLUMNS = 'id,status,source,entry_mode,played_on,course_name,tees,course_rating,slope,holes,total_score,photo_path,draft,xp_awarded';
export const GOLF_HOLE_COLUMNS = 'round_id,hole_no,par,strokes,fairway_hit,gir,putts,penalties';

const num = (v: unknown): number | null => (v === null || v === undefined || v === '' ? null : Number.isFinite(Number(v)) ? Number(v) : null);
const bool = (v: unknown): boolean | null => (v === true ? true : v === false ? false : null);

/** Join round rows with their hole rows. Unknown or malformed rows are dropped, never guessed. */
export function joinRounds(rounds: unknown, holes: unknown): GolfRound[] {
  const byRound = new Map<string, GolfHole[]>();
  for (const h of Array.isArray(holes) ? holes as Record<string, unknown>[] : []) {
    if (typeof h?.round_id !== 'string') continue;
    const list = byRound.get(h.round_id) ?? [];
    list.push({
      hole_no: Number(h.hole_no), par: Number(h.par), strokes: Number(h.strokes),
      fairway_hit: bool(h.fairway_hit), gir: bool(h.gir), putts: num(h.putts), penalties: num(h.penalties) ?? 0,
    });
    byRound.set(h.round_id, list);
  }
  const out: GolfRound[] = [];
  for (const r of Array.isArray(rounds) ? rounds as Record<string, unknown>[] : []) {
    if (typeof r?.id !== 'string') continue;
    out.push({
      id: r.id,
      status: r.status === 'draft' ? 'draft' : 'saved',
      source: r.source === 'photo' ? 'photo' : 'manual',
      entry_mode: r.entry_mode === 'total' ? 'total' : 'holes',
      played_on: typeof r.played_on === 'string' ? r.played_on : null,
      course_name: typeof r.course_name === 'string' ? r.course_name : null,
      tees: typeof r.tees === 'string' ? r.tees : null,
      course_rating: num(r.course_rating),
      slope: num(r.slope),
      holes: Number(r.holes) === 9 ? 9 : 18,
      total_score: num(r.total_score),
      photo_path: typeof r.photo_path === 'string' ? r.photo_path : null,
      draft: r.draft && typeof r.draft === 'object' ? r.draft as Record<string, unknown> : null,
      xp_awarded: num(r.xp_awarded) ?? 0,
      hole_scores: (byRound.get(r.id) ?? []).sort((a, b) => a.hole_no - b.hole_no),
    });
  }
  return out;
}
