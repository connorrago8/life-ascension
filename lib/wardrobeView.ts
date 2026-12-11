export type WardrobeState = 'worn' | 'new' | 'unlocked' | 'locked';

export type WardrobeFilter = {
  state?: 'all' | WardrobeState;
  wearSlot?: string | null;
  query?: string;
};

export type ViewItem = {
  id: string;
  label: string;
  unlockLevel: number;
  wearSlot?: string;
  owned?: boolean;
  worn?: boolean;
  fresh?: boolean;
};

export function itemState(item: ViewItem): WardrobeState {
  if (item.worn) return 'worn';
  if (item.owned && item.fresh) return 'new';
  if (item.owned) return 'unlocked';
  return 'locked';
}

export function stateCopy(state: WardrobeState, level?: number): string {
  if (state === 'worn') return 'Equipped';
  if (state === 'new') return 'New gear';
  if (state === 'unlocked') return 'Ready to wear';
  return `Unlocks at Level ${level ?? ''}`.trim();
}

export const WARDROBE_COPY = {
  loading: 'Checking wardrobe…',
  saved: (item: string) => `${item} equipped`,
  failed: "Outfit didn't save. Your previous gear is still on.",
};

/** Pieces read as an unlock ladder: lowest unlock level first, then name. State is shown by badge, not by position. */
export function sortItems<T extends ViewItem>(items: readonly T[]): T[] {
  return [...items].sort((a, b) => {
    if (a.unlockLevel !== b.unlockLevel) return a.unlockLevel - b.unlockLevel;
    const label = a.label.localeCompare(b.label);
    return label !== 0 ? label : a.id.localeCompare(b.id);
  });
}

export function filterItems<T extends ViewItem>(items: readonly T[], filter: WardrobeFilter = {}): T[] {
  const query = (filter.query ?? '').trim().toLowerCase();
  const state = filter.state ?? 'all';
  return sortItems(items).filter((item) => {
    if (state !== 'all' && itemState(item) !== state) return false;
    if (filter.wearSlot && item.wearSlot !== filter.wearSlot) return false;
    if (query && !item.label.toLowerCase().includes(query)) return false;
    return true;
  });
}

export function stateCounts(items: readonly ViewItem[]): Record<'all' | WardrobeState, number> {
  const counts = { all: items.length, worn: 0, new: 0, unlocked: 0, locked: 0 };
  for (const item of items) counts[itemState(item)] += 1;
  return counts;
}
