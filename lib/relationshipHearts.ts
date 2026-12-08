export const HEART_RANKS = [
  'Cordial', 'Familiar', 'Friendly', 'In Step', 'Close', 'Trusted',
  'In Sync', 'Steady', 'Devoted', 'Kindred', 'Hearthbound',
] as const;

export type HeartProgress = {
  credits: number;
  cap: 30;
  hearts: number;
  rank: (typeof HEART_RANKS)[number];
  nextRank: (typeof HEART_RANKS)[number] | null;
  creditsTowardNext: number;
  needed: 3;
  full: boolean;
  label: string;
};

export function heartProgress(credits: number): HeartProgress {
  const safe = Number.isFinite(credits) ? Math.max(0, Math.floor(credits)) : 0;
  const capped = Math.min(safe, 30);
  const hearts = Math.floor(capped / 3);
  const creditsTowardNext = capped % 3;
  const full = hearts === 10;
  return {
    credits: safe,
    cap: 30,
    hearts,
    rank: HEART_RANKS[hearts],
    nextRank: full ? null : HEART_RANKS[hearts + 1],
    creditsTowardNext,
    needed: 3,
    full,
    label: full ? '10 hearts' : `${creditsTowardNext} of 3 toward the next heart`,
  };
}

const seenHearts = new Map<string, number>();

export function heartGainNote(bondId: string, hearts: number, rank: string): string | null {
  const previous = seenHearts.get(bondId);
  seenHearts.set(bondId, hearts);
  if (previous === undefined || hearts <= previous) return null;
  return `Another heart: ${rank}.`;
}
