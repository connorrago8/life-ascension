import type { CompletionMethod, QuestPurpose } from './types.ts';

/** Display rows for the five v3.1 purpose fields. Copy is generic and holds no personal data. */
export type PurposeRows = {
  assignedBy: string;
  supports: string;
  whyNow: string;
  progressionStage: string;
  completionMethod: string;
};

const ASSIGNED_BY: Record<QuestPurpose['assignedByCode'], string> = {
  health_director: 'Health Director',
  finance_director: 'Finance Director',
};

const SUPPORTS: Record<QuestPurpose['supportsCode'], string> = {
  sleep_base: 'A steady bedtime that holds up around variable shifts',
  payday_review: 'A calm payday routine: look at what is due, then decide',
  general: 'Your steady progress',
};

const WHY: Record<QuestPurpose['whyCode'], string> = {
  building_habit: 'Bedtime is the base of the season. Tonight keeps it steady.',
  weekly_rhythm: 'Your weekly rhythm is steady, so this is a light check, not a daily task.',
  payday_today: 'Pay posts today. This is the one check that keeps the next two weeks calm.',
  recovery_small_step: 'Recent nights slipped. No penalty. One small wind-down cue is enough for tonight.',
  catch_up: 'A past payday check is still open. You can finish it any time. No penalty.',
  follow_up: 'Your last check suggests this next step. It is optional. Skipping costs nothing.',
};

const STAGE: Record<QuestPurpose['stage'], string> = {
  awareness: 'Awareness',
  foundation: 'Foundation',
  building: 'Building',
  consistency: 'Consistency',
  independence: 'Independence',
  mastery: 'Mastery',
  maintenance: 'Maintenance',
};

const METHOD: Record<CompletionMethod, string> = {
  self_reported: 'You say it is done',
  assigner_confirmed: 'The assigner confirms it',
  verified: 'Verified from your data',
  manual: 'Tap to complete',
};

export function purposeRows(purpose: QuestPurpose): PurposeRows {
  return {
    assignedBy: ASSIGNED_BY[purpose.assignedByCode],
    supports: SUPPORTS[purpose.supportsCode],
    whyNow: WHY[purpose.whyCode],
    progressionStage: STAGE[purpose.stage],
    completionMethod: purpose.completionMethods.map((method) => METHOD[method]).join(' or '),
  };
}

export const ALL_PURPOSE_COPY: readonly string[] = [
  ...Object.values(ASSIGNED_BY), ...Object.values(SUPPORTS), ...Object.values(WHY), ...Object.values(STAGE), ...Object.values(METHOD),
];
