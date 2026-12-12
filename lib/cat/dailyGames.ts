/** Daily puzzles picked from the game day. Same puzzle all day for everyone; never a reward roll. */
import { daySeed } from './model.ts';

export const WORD_LIST = [
  'TIARA', 'CROWN', 'PURRS', 'WHISK', 'SASSY', 'GLAMS', 'CHARM', 'QUEEN', 'ROYAL', 'TREAT',
  'FANCY', 'GLEAM', 'SHINE', 'PEARL', 'BOWED', 'BRAVE', 'STARS', 'GLINT', 'FLAIR', 'DIVAS',
  'SWISH', 'PLUSH', 'KNEAD', 'NAPPY', 'CREAM', 'TUNAS', 'SNACK', 'DREAM', 'GLOWS', 'CAPES',
];

export function wordOfDay(gameDay: string): string {
  return WORD_LIST[daySeed(gameDay) % WORD_LIST.length];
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

export const MEMORY_FACES = ['🐟', '🧶', '👑', '🎀', '🥛', '⭐'];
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
