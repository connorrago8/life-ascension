/** Display copy for the quest purpose contract. The database stores codes only. */
export type QuestPurposeRow = {
  instance_id: string;
  quest_id: string;
  specialist_id: string;
  assigned_by_code: string;
  supports_code: string;
  why_code: string;
  stage: string;
  completion_methods: string[];
  priority: number;
  state: string;
  retired_reason: string | null;
  assigner_confirmed_at: string | null;
  game_day: string;
  source_ref: string | null;
};

export const ASSIGNED_BY: Record<string, string> = {
  companion: 'Izzy',
  finance_director: 'Finance Director',
  health_director: 'Health Director',
  pharmacy_director: 'Pharmacy Director',
};

export const SUPPORTS: Record<string, string> = {
  shared_time: 'More time together',
  home_together: 'A home that runs smoothly together',
  recharge: 'Rest and recharge',
  payday_review: 'Protect the treasury',
  sleep_base: 'Recovery sets the pace',
  shift_handoff: 'Make shift handoffs reliable',
  general: 'Everyday follow-through',
};

export const WHY_NOW: Record<string, string> = {
  partner_request: 'Izzy asked for this.',
  weekly_rhythm: 'It fits this week’s rhythm.',
  building_habit: 'You are building this habit, so it shows up regularly.',
  recovery_small_step: 'Recent weeks were busy, so this is a smaller step. No penalty for earlier misses.',
  payday_today: 'Today is a scheduled payday.',
};

export const STAGES = ['awareness', 'foundation', 'building', 'consistency', 'independence', 'mastery', 'maintenance'] as const;

export function stageLabel(stage: string): string {
  return stage ? stage.charAt(0).toUpperCase() + stage.slice(1) : 'Awareness';
}

export const METHOD_LABEL: Record<string, string> = {
  self_reported: 'Tell the journal you did it',
  assigner_confirmed: 'Izzy confirms it',
  verified: 'Verified data',
  manual: 'Mark complete',
};

export function completionMethodCopy(methods: string[]): string {
  const parts = methods.map((m) => METHOD_LABEL[m]).filter(Boolean);
  return parts.length ? parts.join(', or ') + '.' : 'Mark complete.';
}

export function purposeLines(row: Pick<QuestPurposeRow, 'assigned_by_code' | 'supports_code' | 'why_code' | 'stage' | 'completion_methods'>) {
  return [
    ['Assigned by', ASSIGNED_BY[row.assigned_by_code] ?? 'A specialist'],
    ['Supports', SUPPORTS[row.supports_code] ?? SUPPORTS.general],
    ['Why now', WHY_NOW[row.why_code] ?? ''],
    ['Progression stage', stageLabel(row.stage)],
    ['Completion method', completionMethodCopy(row.completion_methods)],
  ] as const;
}

/** Owner memory text must not carry amounts or long numbers. Mirrors public._st_text_ok. */
export function memoryTextAllowed(text: string): boolean {
  const t = text.trim();
  return t.length > 0 && t.length <= 200 && !/[$]/.test(t) && !/[0-9]{4,}/.test(t);
}
