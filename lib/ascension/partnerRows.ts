/** Quests a partner sends always land on the main board: capped rows plus every open partner row, once each. */
export function withPartnerRows<T extends { key: string; status: string; fromPartner?: true }>(ranked: readonly T[], all: readonly T[]): T[] {
  const seen = new Set(ranked.map((row) => row.key));
  const extra = all.filter((row) => row.fromPartner && row.status === 'available' && !seen.has(row.key));
  const unique = new Map<string, T>();
  for (const row of [...ranked, ...extra]) if (!unique.has(row.key)) unique.set(row.key, row);
  return [...unique.values()];
}

/** "From Izzy" on Connor's board, "From Connor" on hers. */
export function partnerBadge(mode: string): string {
  return mode === 'companion' ? 'From Connor' : 'From Izzy';
}
