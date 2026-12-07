/** Izzy's profile card. Activity days are hers alone. */

export type ProfileGear = {
  id: string;
  label: string;
  unlockLevel: number;
  wearSlotLabel?: string;
  rarity?: string;
  unlockedAt?: string | null;
  worn?: boolean;
  wornAt?: string | null;
};

export function activeDaysThisWeek(days: readonly string[], weekStartDay: string): number {
  return new Set(days.filter((day) => day >= weekStartDay)).size;
}

export function activityWeekLine(count: number): string {
  return `Active days this week: ${count}`;
}

export function recentGear(items: readonly ProfileGear[]): ProfileGear[] {
  return [...items]
    .filter((item) => item.unlockedAt)
    .sort((a, b) => (b.unlockedAt ?? '').localeCompare(a.unlockedAt ?? ''))
    .slice(0, 3);
}

export function favoriteGear(items: readonly ProfileGear[], favoriteId: string | null): ProfileGear | null {
  if (favoriteId) return items.find((item) => item.id === favoriteId) ?? null;
  const worn = items.filter((item) => item.worn).sort((a, b) => (b.wornAt ?? '').localeCompare(a.wornAt ?? ''));
  return worn[0] ?? null;
}

export const PROFILE_EMPTY = {
  badges: 'Your badges will appear here.',
  favorite: 'Choose a piece of gear.',
  error: "Profile couldn't load. Try again.",
};
