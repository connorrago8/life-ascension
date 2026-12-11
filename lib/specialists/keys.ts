import type { Assignment, RuleId, SpecialistId } from './types.ts';

export function assignmentKey(specialist: SpecialistId, ruleId: RuleId, gameDay: string): string {
  return `${specialist}:${ruleId}:${gameDay}`;
}

/** Idempotent generation: drop anything whose key already exists, and duplicates inside the batch. */
export function dedupeAssignments(existingKeys: Iterable<string>, proposed: readonly Assignment[]): Assignment[] {
  const seen = new Set(existingKeys);
  const out: Assignment[] = [];
  for (const item of proposed) {
    if (seen.has(item.key)) continue;
    seen.add(item.key);
    out.push(item);
  }
  return out;
}
