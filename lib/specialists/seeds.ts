import type { MemoryEntry } from './types.ts';

/**
 * Starting memory for the two specialists, taken from the Health v2 and
 * Finance v2 playbook rules (never from the Finance appendix). Facts the game
 * itself guarantees are `verified`. Things Connor told us are `self_reported`.
 * Guesses are `interpretation` with low confidence and say so. All of it is
 * editable and none of it carries amounts, dates with years, names, or notes.
 */
export const HEALTH_MEMORY_SEEDS: readonly MemoryEntry[] = [
  { key: 'bedtime_target', specialist: 'health', kind: 'routine', epistemic: 'verified', confidence: 'high',
    body: 'Bedtime target is 11 PM. The game day rolls over at 5 AM Central.' },
  { key: 'no_penalty_rule', specialist: 'health', kind: 'context', epistemic: 'verified', confidence: 'high',
    body: 'Missed nights carry no penalty and never reduce earned XP.' },
  { key: 'shift_variability', specialist: 'health', kind: 'context', epistemic: 'self_reported', confidence: 'medium',
    body: 'Shifts vary, and a close can push bedtime later.' },
  { key: 'low_friction', specialist: 'health', kind: 'preference', epistemic: 'self_reported', confidence: 'medium',
    body: 'Keep it to one or two taps on a phone.' },
  { key: 'nutrition_optional', specialist: 'health', kind: 'preference', epistemic: 'self_reported', confidence: 'medium',
    body: 'Food logging is optional and earns 0 XP. It stays private to you.' },
  { key: 'wind_down_cue', specialist: 'health', kind: 'strategy', epistemic: 'interpretation', confidence: 'low',
    body: 'A short wind-down cue before 11 PM may help after a close. Not tested yet. This is a guess, not a fact.' },
];

export const FINANCE_MEMORY_SEEDS: readonly MemoryEntry[] = [
  { key: 'payday_cadence', specialist: 'finance', kind: 'routine', epistemic: 'verified', confidence: 'high',
    body: 'Payday checks run every 14 days through spring, once pay has posted.' },
  { key: 'equal_credit', specialist: 'finance', kind: 'preference', epistemic: 'verified', confidence: 'high',
    body: 'Minimum only, review needed and extra payment all earn the same quest credit.' },
  { key: 'private_figures', specialist: 'finance', kind: 'context', epistemic: 'verified', confidence: 'high',
    body: 'Figures and account details stay in your private finance store, never in the game.' },
  { key: 'no_money_movement', specialist: 'finance', kind: 'context', epistemic: 'verified', confidence: 'high',
    body: 'The game never moves money and never contacts a lender.' },
  { key: 'followups_optional', specialist: 'finance', kind: 'preference', epistemic: 'verified', confidence: 'high',
    body: 'Follow-up quests are optional suggestions you accept first. Skipping costs nothing.' },
  { key: 'prep_ahead', specialist: 'finance', kind: 'strategy', epistemic: 'interpretation', confidence: 'low',
    body: 'Looking over what is due the day before may cut down review-needed results. Not tested yet. A guess.' },
];

export const ALL_MEMORY_SEEDS: readonly MemoryEntry[] = [...HEALTH_MEMORY_SEEDS, ...FINANCE_MEMORY_SEEDS];
