export type GrantCosmetic = { id: string; unlockLevel: number; grantKind: 'level' | 'activity' };
export type OwnedCosmetic = { id: string; fresh: boolean; worn: boolean };

/** Catch-up grant. New rows are fresh and unworn. A second pass inserts nothing. */
export function grantUnlockedLevel(
  catalog: readonly GrantCosmetic[],
  level: number,
  owned: readonly OwnedCosmetic[],
): { owned: OwnedCosmetic[]; inserted: string[] } {
  const have = new Set(owned.map((item) => item.id));
  const inserted: string[] = [];
  const next = owned.map((item) => ({ ...item }));
  for (const item of catalog) {
    if (item.grantKind !== 'level' || item.unlockLevel > level || have.has(item.id)) continue;
    next.push({ id: item.id, fresh: true, worn: false });
    inserted.push(item.id);
    have.add(item.id);
  }
  return { owned: next, inserted };
}

export function freshQueue(owned: readonly (OwnedCosmetic & { unlockLevel: number })[]): string[] {
  return owned.filter((item) => item.fresh).sort((a, b) => a.unlockLevel - b.unlockLevel).map((item) => item.id);
}
