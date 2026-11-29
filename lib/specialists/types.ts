/**
 * Specialist starter quests (Health, Finance). Pure types, no I/O.
 *
 * Vocabulary matches the shared schema in 202611280100_specialist_loop.sql
 * (owned by the Izzy track): stages, completion methods, memory kinds and
 * epistemic statuses use the same codes. Nothing here stores amounts,
 * balances, account names, notes, or patient/staff data.
 */

export type SpecialistId = 'health' | 'finance';

export type RuleId =
  | 'health.lights_out.v1'
  | 'health.sunday_followup.v1'
  | 'finance.payday_check.v1'
  | 'finance.payday_catch_up.v1'
  | 'finance.followup_pay_down_card.v1'
  | 'finance.followup_cash_buffer.v1';

/** Quest sources named in Founder Vision v3.1 section 4. */
export type QuestSource = 'recurring_routine' | 'calendar' | 'data' | 'journal' | 'goal' | 'recovery' | 'mastery';

/** Lower tier wins. Used only by the inflation guardrail. Maps to quest_purpose.priority 1..3. */
export type QuestTier = 'required' | 'routine' | 'optional' | 'suggestion';

/** v3.1 section 7. Same list as quest_purpose.stage. */
export const PROGRESSION_STAGES = [
  'awareness', 'foundation', 'building', 'consistency', 'independence', 'mastery', 'maintenance',
] as const;
export type ProgressionStage = (typeof PROGRESSION_STAGES)[number];

/** v3.1 section 5. Only verified and an explicit self-report may complete without a tap. */
export type EvidenceLevel = 'verified' | 'self_reported' | 'assigner_confirmed' | 'estimated' | 'uncertain';

/** quest_purpose.completion_methods. */
export type CompletionMethod = 'self_reported' | 'assigner_confirmed' | 'verified' | 'manual';

/** Display rows for v3.1 section 3, item 5. Rendered from codes by purposeCopy.ts. */
export type QuestPurpose = {
  assignedByCode: 'health_director' | 'finance_director';
  supportsCode: 'sleep_base' | 'payday_review' | 'general';
  whyCode: 'building_habit' | 'weekly_rhythm' | 'payday_today' | 'recovery_small_step' | 'catch_up' | 'follow_up';
  stage: ProgressionStage;
  completionMethods: readonly CompletionMethod[];
};

/** Same codes as specialist_habit_state.reminder_level. */
export type ReminderLevel = 'full' | 'light' | 'none';
export type BoardPresence = 'daily' | 'on_due_day' | 'weekly_check';
export type AdaptAction =
  | 'keep' | 'advance' | 'simplify' | 'catch_up' | 'reduce_reminders' | 'retire_from_daily' | 'reactivate';

/** Result of Evaluate and Adapt. Never changes XP and never penalises a miss. */
export type Evaluation = {
  stage: ProgressionStage;
  reminder: ReminderLevel;
  presence: BoardPresence;
  suggestedSize: 'normal' | 'small';
  action: AdaptAction;
};

export type Assignment = {
  /** specialist:rule:gameDay. The same key is never generated twice. */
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

/** Same codes as specialist_memory. Verified facts are separate from interpretations. */
export type MemoryKind = 'preference' | 'routine' | 'strategy' | 'habit' | 'context';
export type MemoryEpistemic = 'verified' | 'self_reported' | 'interpretation' | 'unknown';
export type MemoryConfidence = 'high' | 'medium' | 'low';

export type MemoryEntry = {
  /** Matches ^[a-z][a-z_]{1,39}$. Unique per specialist. */
  key: string;
  specialist: SpecialistId;
  kind: MemoryKind;
  epistemic: MemoryEpistemic;
  confidence: MemoryConfidence;
  /** 1 to 200 characters, no `$`, no run of 4 or more digits (mirrors _st_text_ok). */
  body: string;
  /** True once Connor edited it. Specialists never overwrite an edited entry. */
  userEdited?: boolean;
};

export type SpecialistRun = {
  specialist: SpecialistId;
  gameDay: string;
  assignments: Assignment[];
  evaluation: Evaluation;
  /** Entries the specialist wants stored. Edited entries are never overwritten. */
  memoryProposals: MemoryEntry[];
};
