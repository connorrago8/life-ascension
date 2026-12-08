import { weekStart } from './questStreak.ts';

export type CoupleQuestView = {
  id: string;
  title: string;
  description: string | null;
  cadence: string;
  dueAt: string | null;
  myDone: boolean;
  partnerDone: boolean;
  awarded: boolean;
  goalId?: string | null;
  goalTitle?: string | null;
};

export type CoupleBucket = 'today' | 'week' | 'upcoming' | 'completed';

export function parseCoupleQuest(value: unknown): CoupleQuestView | null {
  if (!value || typeof value !== 'object') return null;
  const row = value as Record<string, unknown>;
  if (typeof row.id !== 'string' || typeof row.title !== 'string') return null;
  return {
    id: row.id,
    title: row.title,
    description: typeof row.description === 'string' ? row.description : null,
    cadence: typeof row.cadence === 'string' ? row.cadence : 'weekly',
    dueAt: typeof row.dueAt === 'string' ? row.dueAt : null,
    myDone: row.myDone === true,
    partnerDone: row.partnerDone === true,
    awarded: row.awarded === true,
    goalId: typeof row.goalId === 'string' ? row.goalId : null,
    goalTitle: typeof row.goalTitle === 'string' ? row.goalTitle : null,
  };
}

/** Connor's finished half leaves his board. Izzy's unfinished half stays open, and the reverse is the same rule. */
export function coupleBoardPlace(quest: Pick<CoupleQuestView, 'myDone'>): { status: 'completed' | 'available'; place: 'history' | 'current' } {
  if (quest.myDone) return { status: 'completed', place: 'history' };
  return { status: 'available', place: 'current' };
}

/** A refresh of an award that already landed pays nothing again. Amounts stay on the server. */
export function coupleAwardAgain(result: { awarded?: boolean; already?: boolean } | null | undefined): number {
  if (!result || result.already || result.awarded !== true) return 0;
  return 1;
}

/** Each person's own mark decides their row. A partner's unfinished part does not keep yours open. */
export function coupleBucket(quest: CoupleQuestView, today: string, weekEnd: string): CoupleBucket {
  if (quest.myDone) return 'completed';
  if (quest.dueAt) {
    const day = quest.dueAt.slice(0, 10);
    if (day <= today) return 'today';
    if (day <= weekEnd) return 'week';
    return 'upcoming';
  }
  if (quest.cadence === 'weekly' || quest.cadence === 'monthly') return 'week';
  return 'today';
}

export function coupleMarkMessage(result: unknown): string {
  const row = result && typeof result === 'object' ? result as { awarded?: boolean; already?: boolean } : {};
  if (row.awarded) return 'Both parts are done. XP stays on each account.';
  if (row.already) return 'Already recorded for this period.';
  return 'Your part is marked. Their part stays separate.';
}

/** Match the server's shared occurrence key, so next week/month opens normally. */
export function couplePeriodKey(cadence: string, gameDay: string): string {
  if (cadence === 'weekly') return weekStart(gameDay);
  if (cadence === 'monthly') return gameDay.slice(0, 7) + '-01';
  return '0001-01-01';
}

/** Undated shared ideas are opportunities, not calendar deadlines. */
export function coupleAvailabilityLabel(cadence: string): string {
  if (cadence === 'weekly') return 'Available this week';
  if (cadence === 'monthly') return 'Available this month';
  if (cadence === 'daily') return 'Available today';
  return 'Anytime';
}
