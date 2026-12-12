/** Izzy's daily puzzles. Same puzzle all day, picked from the game day. Never a reward roll. */
import { IZZY_CONFIG } from './config.ts';

export function daySeed(text: string): number {
  let hash = 2166136261;
  for (let i = 0; i < text.length; i += 1) { hash ^= text.charCodeAt(i); hash = Math.imul(hash, 16777619) >>> 0; }
  return hash >>> 0;
}

export const WORD_LIST = [
  'BLOOM', 'CHARM', 'CROWN', 'DREAM', 'GLEAM', 'SHINE', 'PEARL', 'BRAVE', 'STARS', 'GLINT',
  'FLAIR', 'HEART', 'LIGHT', 'MAGIC', 'NIGHT', 'OCEAN', 'QUEEN', 'ROYAL', 'SPARK', 'SWEET',
  'TIARA', 'VIVID', 'WALTZ', 'HONEY', 'LUNAR', 'PEACH', 'CLOUD', 'FROST', 'GRACE', 'JEWEL',
];

export function wordOfDay(gameDay: string): string {
  return WORD_LIST[daySeed('word:' + gameDay) % WORD_LIST.length];
}

export type LetterMark = 'hit' | 'near' | 'miss';
export function markGuess(guess: string, answer: string): LetterMark[] {
  const g = guess.toUpperCase().split('');
  const a = answer.toUpperCase().split('');
  const marks: LetterMark[] = g.map(() => 'miss');
  const left: Record<string, number> = {};
  g.forEach((ch, i) => { if (ch === a[i]) marks[i] = 'hit'; else left[a[i]] = (left[a[i]] ?? 0) + 1; });
  g.forEach((ch, i) => { if (marks[i] !== 'hit' && (left[ch] ?? 0) > 0) { marks[i] = 'near'; left[ch] -= 1; } });
  return marks;
}

function seeded(seed: number) {
  let s = seed || 1;
  return () => { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; return ((s >>> 0) % 100000) / 100000; };
}

export const MEMORY_FACES = ['✦', '♥', '☾', '✿', '◆', '♛'];
export function memoryDeck(gameDay: string): string[] {
  const deck = [...MEMORY_FACES, ...MEMORY_FACES];
  const rnd = seeded(daySeed('memory:' + gameDay));
  for (let i = deck.length - 1; i > 0; i -= 1) { const j = Math.floor(rnd() * (i + 1)); [deck[i], deck[j]] = [deck[j], deck[i]]; }
  return deck;
}

/** Nine tiles 1..19 and a target that three of them always reach. */
export function numberPuzzle(gameDay: string): { tiles: number[]; target: number } {
  const rnd = seeded(daySeed('number:' + gameDay));
  const tiles = Array.from({ length: 9 }, () => 1 + Math.floor(rnd() * 19));
  const picks = new Set<number>();
  while (picks.size < 3) picks.add(Math.floor(rnd() * 9));
  const target = [...picks].reduce((sum, i) => sum + tiles[i], 0);
  return { tiles, target };
}

export type WordleShare = { puzzle: number; score: number | 'X'; hard: boolean; rows: string[] };
export type WordleResult = { ok: true; share: WordleShare } | { ok: false; error: string };
const SQUARES = ['⬛', '⬜', '🟨', '🟩', '🟧', '🟦'];
const CORRECT = ['🟩', '🟧'];

export function expectedWordle(gameDay: string, epoch: string = IZZY_CONFIG.wordleEpoch): number {
  return Math.round((Date.parse(gameDay + 'T00:00:00Z') - Date.parse(epoch + 'T00:00:00Z')) / 86400000);
}

/** NYT Wordle share text. Only the header and grid are read; the server re-checks the header. */
export function parseWordleShare(text: string, gameDay: string, slack: number = IZZY_CONFIG.wordleDaySlack): WordleResult {
  if (!text || text.length > 600) return { ok: false, error: 'Paste the Wordle share text' };
  const lines = text.split('\n').map((l) => l.replace(/[\uFE0F\u00A0\r]/g, ' ').trim()).filter(Boolean);
  if (lines.length < 2) return { ok: false, error: 'Paste the whole share, header and grid' };
  const head = /^Wordle\s+([0-9][0-9,.]{0,6})\s+([1-6X])\/6(\*?)$/.exec(lines[0]);
  if (!head) return { ok: false, error: 'The first line should look like "Wordle 1,636 4/6"' };
  const puzzle = Number(head[1].replace(/[,.]/g, ''));
  if (Math.abs(puzzle - expectedWordle(gameDay)) > slack) return { ok: false, error: "That isn't today's Wordle" };
  const rows: string[] = [];
  for (const line of lines.slice(1)) {
    if (/^https?:\/\//.test(line)) continue;
    const c = Array.from(line);
    if (c.length !== 5 || !c.every((ch) => SQUARES.includes(ch))) return { ok: false, error: 'Each grid row should be 5 squares' };
    rows.push(line);
  }
  const score: number | 'X' = head[2] === 'X' ? 'X' : Number(head[2]);
  if (score === 'X' ? rows.length !== 6 : rows.length !== score) return { ok: false, error: 'The grid rows do not match the score' };
  for (let i = 0; i < rows.length; i += 1) {
    const solved = Array.from(rows[i]).every((c) => CORRECT.includes(c));
    if (solved !== (score !== 'X' && i === rows.length - 1)) return { ok: false, error: 'Only the last row of a solved grid can be all correct' };
  }
  return { ok: true, share: { puzzle, score, hard: head[3] === '*', rows } };
}
