import type { DateCost, DateDuration, DateNightIdea, DateSetting } from './dateNightIdeas.ts';

export type DateFilters = {
  cost: DateCost | null;
  duration: DateDuration | null;
  setting: DateSetting | null;
  rainy?: boolean;
};

export type PlannedDate = {
  id: string;
  title: string;
  dueAt: string | null;
  planStatus?: string | null;
};

export function filterIdeas(ideas: readonly DateNightIdea[], filters: DateFilters): DateNightIdea[] {
  return ideas.filter((idea) => {
    if (filters.cost && idea.cost !== filters.cost) return false;
    if (filters.duration && idea.duration !== filters.duration) return false;
    if (filters.setting && idea.setting !== filters.setting) return false;
    if (filters.rainy && idea.rainy !== true) return false;
    return true;
  });
}

export function planState(row: { planStatus?: string | null }): 'proposed' | 'agreed' | 'declined' | 'unknown' {
  if (row.planStatus === 'proposed' || row.planStatus === 'agreed' || row.planStatus === 'declined') return row.planStatus;
  return 'unknown';
}

/** Earliest agreed date still in the future. Declined and past nights stay off this card. */
export function nextDate<T extends PlannedDate>(rows: readonly T[], nowIso: string): T | null {
  const upcoming = rows
    .filter((row) => row.planStatus === 'agreed' && typeof row.dueAt === 'string' && row.dueAt > nowIso)
    .slice()
    .sort((a, b) => (a.dueAt! < b.dueAt! ? -1 : 1));
  return upcoming[0] ?? null;
}

export function datePlanError(message: string, partner: string): string {
  if (message.includes('Duplicate title')) return 'You already have a date with that name.';
  if (message.includes('Invalid date night')) return 'That plan needs a weekday, a time, and 1 to 5 activities.';
  if (message.includes('Date not agreed yet')) return `Waiting for ${partner} to accept.`;
  return message;
}

export function partnerLabel(role: string | null | undefined, name: string | null | undefined): string {
  const trimmed = name?.trim();
  if (trimmed) return trimmed;
  if (role === 'companion') return 'Connor';
  if (role === 'adventurer' || role === 'inviter') return 'Izzy';
  return 'your partner';
}

/** Both partners marked it (the award exists). A finished date is no longer the next date. */
export function datePlanFinished(row: { awarded?: boolean; myDone?: boolean; partnerDone?: boolean }): boolean {
  return row.awarded === true || (row.myDone === true && row.partnerDone === true);
}
