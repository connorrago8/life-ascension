/**
 * Scorecard photo parsing. Pluggable: the upload route calls parseScorecard(), which uses whichever
 * ScorecardParser is registered. Today only the stub exists, so uploads create an EMPTY draft that the
 * player fills in next to the photo. Results are never invented.
 *
 * To enable real parsing, add a parser (e.g. a vision model via Vercel AI Gateway, Google Cloud Vision,
 * or Azure Document Intelligence), register it in PARSERS, and set GOLF_SCORECARD_PARSER=<name>.
 * Any parser output still goes through sanitizeScorecardDraft() and the player's review before saving.
 * See docs/golf-mode.md.
 */

export type ScorecardHoleDraft = { par: number | null; strokes: number | null; putts: number | null };
export type ScorecardDraft = {
  holes: 9 | 18;
  course_name: string | null;
  played_on: string | null;
  tees: string | null;
  hole_scores: ScorecardHoleDraft[];
};
export type ScorecardParseResult = {
  parser: string;
  status: 'parsed' | 'unavailable' | 'failed';
  note: string;
  draft: ScorecardDraft;
};
export interface ScorecardParser {
  name: string;
  parse(input: { bytes: Uint8Array; type: string }): Promise<ScorecardParseResult>;
}

export const emptyScorecardDraft = (holes: 9 | 18 = 18): ScorecardDraft => ({
  holes, course_name: null, played_on: null, tees: null,
  hole_scores: Array.from({ length: holes }, () => ({ par: null, strokes: null, putts: null })),
});

export const stubScorecardParser: ScorecardParser = {
  name: 'stub',
  async parse() {
    return {
      parser: 'stub', status: 'unavailable', draft: emptyScorecardDraft(18),
      note: 'Automatic reading is not turned on yet. Your photo is saved privately; type the scores in below.',
    };
  },
};

const PARSERS: Record<string, ScorecardParser> = { stub: stubScorecardParser };

export function scorecardParser(name: string | undefined = process.env.GOLF_SCORECARD_PARSER): ScorecardParser {
  return (name && PARSERS[name]) || stubScorecardParser;
}

const intIn = (v: unknown, lo: number, hi: number) => {
  const n = typeof v === 'number' ? v : typeof v === 'string' && v.trim() ? Number(v) : NaN;
  return Number.isInteger(n) && n >= lo && n <= hi ? n : null;
};

/** Keep only values that fit the round form. Anything out of range becomes blank for the player to fill. */
export function sanitizeScorecardDraft(raw: unknown): ScorecardDraft {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const holes: 9 | 18 = Number(r.holes) === 9 ? 9 : 18;
  const list = Array.isArray(r.hole_scores) ? r.hole_scores as Record<string, unknown>[] : [];
  const text = (v: unknown, max: number) => (typeof v === 'string' && v.trim() && v.trim().length <= max ? v.trim() : null);
  const date = typeof r.played_on === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(r.played_on) ? r.played_on : null;
  return {
    holes,
    course_name: text(r.course_name, 120),
    played_on: date,
    tees: text(r.tees, 40),
    hole_scores: Array.from({ length: holes }, (_, i) => {
      const h = list[i] ?? {};
      const strokes = intIn(h.strokes, 1, 20);
      const putts = intIn(h.putts, 0, 10);
      return { par: intIn(h.par, 3, 6), strokes, putts: putts !== null && strokes !== null && putts > strokes ? null : putts };
    }),
  };
}

export async function parseScorecard(input: { bytes: Uint8Array; type: string }, parser: ScorecardParser = scorecardParser()): Promise<ScorecardParseResult> {
  try {
    const result = await parser.parse(input);
    return { ...result, draft: sanitizeScorecardDraft(result.draft) };
  } catch {
    return { parser: parser.name, status: 'failed', note: 'The photo could not be read. Type the scores in below.', draft: emptyScorecardDraft(18) };
  }
}
