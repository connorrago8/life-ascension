/**
 * Specialist starter quests (Health, Finance). Pure types, no I/O.
 *
 * The shared quest-purpose, memory and correction schema is owned by the Izzy
 * track. These types are the generator-side contract only. When that schema is
 * published, an adapter maps `QuestPurpose` and `MemoryEntry` onto it. Nothing
 * here stores amounts, balances, account names, notes, or patient/staff data.
 */

export type SpecialistId = 'health' | 'finance';

export type RuleId =
  | 'health.lights_out_nightly'
  | 'health.sunday_followup'
  | 'finance.payday_check'
  | 'finance.followup_pay_down_card'
  | 'finance.followup_cash_buffer';

/** Quest sources named in Founder Vision v3.1 section 4. */
export type QuestSource = 'recurring_routine' | 'calendar' | 'data' | 'journal' | 'goal' | 'recovery' | 'mastery';

/** Lower tier wins. Used only by the inflation guardrail. */
export type QuestTier = 'required' | 'routine' | 'optional' | 'suggestion';

/** v3.1 section 7. */
export const PROGRESSION_STAGES = [
  'awareness',
  'foundation',
  'building',
  'consistency',
  'independence',
  'mastery',
  'maintenance',
] as const;
export type ProgressionStage = (typeof PROGRESSION_STAGES)[number];

/** v3.1 section 5. Only the first two may complete a quest without a tap. */
export type EvidenceLevel = 'verified' | 'self_reported' | 'estimated' | 'uncertain';

export type CompletionMethod = 'verified_data' | 'journal_self_report' | 'manual';

/** v3.1 section 3, item 5. Shown on every generated quest. */
export type QuestPurpose = {
  assignedBy: string;
  supports: string;
  whyNow: string;
  progressionStage: ProgressionStage;
  completionMethod: CompletionMethod;
  /** Plain words for the Completion method row. */
  completionLabel: string;
};

export type ReminderLevel = 'daily' | 'light' | 'quiet' | 'none';
export type BoardPresence = 'daily' | 'on_due_day' | 'weekly_check';
export type AdaptAction = 'keep' | 'advance' | 'simplify' | 'catch_up' | 'reduce_reminders' | 'retire_from_daily' | 'reactivate';

/** Result of the Evaluate and Adapt steps. Never changes XP and never penalises a miss. */
export type Evaluation = {
  stage: ProgressionStage;
  reminder: ReminderLevel;
  presence: BoardPresence;
  action: AdaptAction;
  reason: string;
};

export type Assignment = {
  /** specialist:rule:gameDay. The same key can never be generated twice. */
  key: string;
  specialist: SpecialistId;
  ruleId: RuleId;
  gameDay: string;
  title: string;
  domain: string;
  tier: QuestTier;
  source: QuestSource;
  /** False means a suggestion Connor accepts first. True means assigned without approval. */
  autoAssigned: boolean;
  purpose: QuestPurpose;
};

/** Memory: verified fact versus interpretation (v3.1 section 3, item 6). */
export type MemoryKind = 'verified_fact' | 'interpretation';
export type MemoryCategory = 'preference' | 'routine' | 'strategy' | 'habit' | 'context';
export type MemorySource = 'playbook' | 'completion_history' | 'owner';

export type MemoryEntry = {
  /** Stable key, unique per specialist. Seeds and proposals upsert on it. */
  key: string;
  specialist: SpecialistId;
  category: MemoryCategory;
  kind: MemoryKind;
  text: string;
  source: MemorySource;
  /** Always true. Connor can edit or delete any entry. */
  editable: true;
};

export type SpecialistRun = {
  specialist: SpecialistId;
  gameDay: string;
  assignments: Assignment[];
  evaluation: Evaluation;
  /** Entries the specialist wants stored. Existing owner-edited keys are never overwritten. */
  memoryProposals: MemoryEntry[];
};
