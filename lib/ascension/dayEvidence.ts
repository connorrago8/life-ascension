import type { SessionRole } from '../companionAccess.ts';

/**
 * A day is hit, miss, or unknown.
 * Unknown means no evidence: the night was not synced, the day was not journaled,
 * or the import never arrived. Unknown is not a miss and not a setback.
 * A miss requires a real observation that the goal was not met.
 */
export type DayEvidence = 'hit' | 'miss' | 'unknown';

export const NO_DATA_PROMPT = 'No data - add manually?';

export function classifyDay(hit: boolean, observedMiss: boolean): DayEvidence {
  if (hit) return 'hit';
  if (observedMiss) return 'miss';
  return 'unknown';
}

/** Hits over observed days. Unknown days are left out, so the ratio does not move. */
export function coverageFromDays(days: readonly DayEvidence[]): { hits: number; observed: number; ratio: number | null } {
  const hits = days.filter((day) => day === 'hit').length;
  const observed = days.filter((day) => day !== 'unknown').length;
  return { hits, observed, ratio: observed === 0 ? null : hits / observed };
}

/**
 * Consecutive misses, newest last. Unknown days are skipped, so the counter
 * stays where it was. A hit stops the run.
 */
export function setbackStreak(daysNewestLast: readonly DayEvidence[]): number {
  let count = 0;
  for (let index = daysNewestLast.length - 1; index >= 0; index -= 1) {
    const day = daysNewestLast[index];
    if (day === 'unknown') continue;
    if (day === 'miss') count += 1;
    else break;
  }
  return count;
}

/** Consecutive hits, newest last. Unknown days are skipped. A miss stops the run. */
export function neutralStreak(daysNewestLast: readonly DayEvidence[]): number {
  let count = 0;
  for (let index = daysNewestLast.length - 1; index >= 0; index -= 1) {
    const day = daysNewestLast[index];
    if (day === 'unknown') continue;
    if (day === 'hit') count += 1;
    else break;
  }
  return count;
}

/** A mastery week. Unknown does not add a week and does not wipe the run. */
export function nextMasteryRun(run: number, mark: 'met' | 'missed' | 'unknown'): number {
  if (mark === 'met') return run + 1;
  if (mark === 'missed') return 0;
  return run;
}

/**
 * Nutrition has no failure state for a blank day. A saved entry, or any
 * observed number including zero, is a hit. Nulls and an empty diary are unknown.
 */
export function nutritionDayEvidence(entries: number, observedValues: readonly (number | null)[]): DayEvidence {
  if (entries > 0) return 'hit';
  if (observedValues.some((value) => value !== null && Number.isFinite(value))) return 'hit';
  return 'unknown';
}

export type NoDataPromptModel = {
  questId: string;
  gameDay: string;
  label: typeof NO_DATA_PROMPT;
};

/** Connor's own prompts. Companion sessions, including Izzy, get none. */
export function noDataPromptVisible(role: SessionRole): boolean {
  return role === 'adventurer';
}

export function unknownDayPrompts(input: {
  role: SessionRole;
  questId: string;
  days: readonly string[];
  evidence: (day: string) => DayEvidence;
  dismissed: readonly string[];
}): NoDataPromptModel[] {
  if (!noDataPromptVisible(input.role)) return [];
  const hidden = new Set(input.dismissed);
  const prompts: NoDataPromptModel[] = [];
  for (const gameDay of input.days) {
    const key = `${input.questId}:${gameDay}`;
    if (hidden.has(key)) continue;
    if (input.evidence(gameDay) !== 'unknown') continue;
    prompts.push({ questId: input.questId, gameDay, label: NO_DATA_PROMPT });
  }
  return prompts;
}
