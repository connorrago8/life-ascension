/** NYT Wordle share-text parser. Grid text only; the server re-checks the same rules. */
import { CAT_CONFIG } from './config.ts';

export type WordleShare = { puzzle: number; score: number | 'X'; hard: boolean; rows: string[] };
export type WordleResult = { ok: true; share: WordleShare } | { ok: false; error: string };

const SQUARES = ['⬛', '⬜', '🟨', '🟩', '🟧', '🟦'];
const CORRECT = ['🟩', '🟧'];

function cells(line: string): string[] | null {
  const out = Array.from(line);
  return out.every((c) => SQUARES.includes(c)) ? out : null;
}

export function expectedWordle(gameDay: string, epoch: string = CAT_CONFIG.wordleEpoch): number {
  return Math.round((Date.parse(gameDay + 'T00:00:00Z') - Date.parse(epoch + 'T00:00:00Z')) / 86400000);
}

export function parseWordleShare(text: string, gameDay: string, slack: number = CAT_CONFIG.wordleDaySlack): WordleResult {
  if (!text || text.length > 600) return { ok: false, error: 'Paste the Wordle share text' };
  const lines = text.split('\n').map((l) => l.replace(/[\uFE0F\u00A0\r]/g, ' ').trim()).filter(Boolean);
  if (lines.length < 2) return { ok: false, error: 'Paste the whole share, header and grid' };
  const head = /^Wordle\s+([0-9][0-9,.]{0,6})\s+([1-6X])\/6(\*?)$/.exec(lines[0]);
  if (!head) return { ok: false, error: 'The first line should look like "Wordle 1,642 4/6"' };
  const puzzle = Number(head[1].replace(/[,.]/g, ''));
  if (Math.abs(puzzle - expectedWordle(gameDay)) > slack) return { ok: false, error: "That is not today's Wordle" };
  const rows: string[] = [];
  for (const line of lines.slice(1)) {
    if (/^https?:\/\//.test(line)) continue;
    const c = cells(line);
    if (!c || c.length !== 5) return { ok: false, error: 'Each grid row should be 5 squares' };
    rows.push(line);
  }
  const score: number | 'X' = head[2] === 'X' ? 'X' : Number(head[2]);
  if (score === 'X' ? rows.length !== 6 : rows.length !== score) {
    return { ok: false, error: score === 'X' ? 'An X/6 grid has 6 rows' : 'The grid rows do not match the score' };
  }
  for (let i = 0; i < rows.length; i += 1) {
    const solvedRow = Array.from(rows[i]).every((c) => CORRECT.includes(c));
    if (solvedRow !== (score !== 'X' && i === rows.length - 1)) return { ok: false, error: 'Only the last row of a solved grid can be all correct' };
  }
  return { ok: true, share: { puzzle, score, hard: head[3] === '*', rows } };
}
