import type { MemoryEntry, SpecialistId } from './types.ts';

/**
 * Merge seeds or proposals into stored memory. Stored entries always win, so
 * anything Connor edited (or an owner-sourced entry) is never overwritten. A
 * proposal may only add a missing key, or refresh an entry the specialist
 * itself wrote from completion history. Returns the full merged list.
 */
export function mergeMemory(stored: readonly MemoryEntry[], incoming: readonly MemoryEntry[]): MemoryEntry[] {
  const byKey = new Map(stored.map((entry) => [`${entry.specialist}:${entry.key}`, entry]));
  for (const entry of incoming) {
    const id = `${entry.specialist}:${entry.key}`;
    const current = byKey.get(id);
    if (!current) { byKey.set(id, entry); continue; }
    if (current.source === 'completion_history' && entry.source === 'completion_history') byKey.set(id, entry);
  }
  return [...byKey.values()];
}

export function hasMemory(memory: readonly MemoryEntry[], specialist: SpecialistId, key: string): boolean {
  return memory.some((entry) => entry.specialist === specialist && entry.key === key);
}

/** Interpretations are guesses. Only verified facts may drive an automatic change. */
export function verifiedFacts(memory: readonly MemoryEntry[], specialist: SpecialistId): MemoryEntry[] {
  return memory.filter((entry) => entry.specialist === specialist && entry.kind === 'verified_fact');
}
