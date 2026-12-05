import { ADVENTURER_COSMETICS } from './adventurerCosmetics.ts';

export const MILESTONE_LEVELS = [5, 10, 24, 50, 75, 100, 150] as const;

export type RevealPiece = { id: string; unlockLevel: number };

export function connorRevealQueue(previous: number | null, current: number): RevealPiece[] {
  if (previous == null) return [];
  return ADVENTURER_COSMETICS
    .filter((item) => previous < item.unlockLevel && item.unlockLevel <= current)
    .map((item) => ({ id: item.id, unlockLevel: item.unlockLevel }))
    .sort((a, b) => a.unlockLevel - b.unlockLevel);
}

/** Legacy storage is a bare level for the current user. Another user's id re-seeds. */
export function readConnorLevel(raw: string | null, userId: string): { seed: boolean; previous: number | null } {
  if (raw == null || raw === '') return { seed: true, previous: null };
  if (/^\d+$/.test(raw)) return { seed: false, previous: Number(raw) };
  const match = /^([^:]+):(\d+)$/.exec(raw);
  if (!match || match[1] !== userId) return { seed: true, previous: null };
  return { seed: false, previous: Number(match[2]) };
}

export function izzyRevealQueue(items: readonly { id: string; unlockLevel: number; fresh: boolean }[]): string[] {
  return items.filter((item) => item.fresh).sort((a, b) => a.unlockLevel - b.unlockLevel).map((item) => item.id);
}

export function levelUpKind(level: number, hasCosmetic: boolean): 'sheet' | 'quiet' {
  if (hasCosmetic || (MILESTONE_LEVELS as readonly number[]).includes(level)) return 'sheet';
  return 'quiet';
}

export function markSeenAfter(index: number, total: number): boolean {
  return total > 0 && index === total - 1;
}
