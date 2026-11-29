import type { Assignment, QuestTier } from './types.ts';

/** v3.1 section 3, item 1: prefer replacing or retiring a lower-priority quest over adding. */
export const TIER_RANK: Record<QuestTier, number> = { required: 0, routine: 1, optional: 2, suggestion: 3 };

/** Default capacity for open specialist-generated quests on one game day. */
export const SPECIALIST_BOARD_CAPACITY = 5;

/** quest_purpose.priority is 1 (highest) to 3. */
export function tierToPriority(tier: QuestTier): 1 | 2 | 3 {
  return tier === 'required' ? 1 : tier === 'suggestion' ? 3 : 2;
}

export type OpenBoardItem = {
  id: string;
  tier: QuestTier;
  /** Only specialist-generated, unfinished quests can be retired. Connor's own quests never are. */
  specialistGenerated: boolean;
};

export type GuardrailDecision =
  | { kind: 'add'; key: string; overCapacity: boolean }
  | { kind: 'replace'; key: string; retire: string }
  | { kind: 'defer'; key: string; reason: string };

/**
 * Decide, in order, what to do with each new assignment. Never drops one silently:
 * a deferred assignment comes back with a reason. Retiring is not a penalty and
 * never touches XP, history, or completed quests.
 *
 * - Room on the board: add.
 * - Board full and a strictly lower-priority specialist quest exists: replace it.
 * - Board full of equal or higher priority: required quests are still added
 *   (the playbook mandates them) and flagged over capacity; the rest are deferred.
 */
export function planBoard(
  open: readonly OpenBoardItem[],
  proposed: readonly Pick<Assignment, 'key' | 'tier'>[],
  capacity: number = SPECIALIST_BOARD_CAPACITY,
): GuardrailDecision[] {
  const board = open.map((item) => ({ ...item }));
  const decisions: GuardrailDecision[] = [];
  const ordered = [...proposed].sort((a, b) => TIER_RANK[a.tier] - TIER_RANK[b.tier]);
  for (const item of ordered) {
    const generated = board.filter((entry) => entry.specialistGenerated);
    if (generated.length < capacity) {
      board.push({ id: item.key, tier: item.tier, specialistGenerated: true });
      decisions.push({ kind: 'add', key: item.key, overCapacity: false });
      continue;
    }
    const victim = [...generated]
      .filter((entry) => TIER_RANK[entry.tier] > TIER_RANK[item.tier])
      .sort((a, b) => TIER_RANK[b.tier] - TIER_RANK[a.tier])[0];
    if (victim) {
      board.splice(board.indexOf(victim), 1, { id: item.key, tier: item.tier, specialistGenerated: true });
      decisions.push({ kind: 'replace', key: item.key, retire: victim.id });
      continue;
    }
    if (item.tier === 'required') {
      board.push({ id: item.key, tier: item.tier, specialistGenerated: true });
      decisions.push({ kind: 'add', key: item.key, overCapacity: true });
      continue;
    }
    decisions.push({ kind: 'defer', key: item.key, reason: 'Board is full of equal or higher priority quests.' });
  }
  return decisions;
}
