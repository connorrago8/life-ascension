import type { MemoryEntry, SpecialistId } from './types.ts';

const MEMORY_KEY = /^[a-z][a-z_]{1,39}$/;

export function validMemoryEntry(entry: MemoryEntry): boolean {
  return MEMORY_KEY.test(entry.key) && entry.body.length >= 1 && entry.body.length <= 200;
}

/**
 * Merge seeds or proposals into stored memory. A stored entry that Connor
 * edited is never overwritten. A specialist may add a missing key or refresh
 * an entry it wrote itself (not user edited). Returns the full merged list.
 */
export function mergeMemory(stored: readonly MemoryEntry[], incoming: readonly MemoryEntry[]): MemoryEntry[] {
  const byKey = new Map(stored.map((entry) => [`${entry.specialist}:${entry.key}`, entry]));
  for (const entry of incoming) {
    if (!validMemoryEntry(entry)) continue;
    const id = `${entry.specialist}:${entry.key}`;
    const current = byKey.get(id);
    if (!current || !current.userEdited) byKey.set(id, entry);
  }
  return [...byKey.values()];
}

export function memoryFor(memory: readonly MemoryEntry[], specialist: SpecialistId, key: string): MemoryEntry | undefined {
  return memory.find((entry) => entry.specialist === specialist && entry.key === key);
}

/** Interpretations are guesses. Only verified facts may drive an automatic change. */
export function verifiedFacts(memory: readonly MemoryEntry[], specialist: SpecialistId): MemoryEntry[] {
  return memory.filter((entry) => entry.specialist === specialist && entry.epistemic === 'verified');
}
