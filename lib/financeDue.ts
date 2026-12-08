export type DueState = 'hidden' | 'locked' | 'visible' | 'grace' | 'missing' | 'completed';

function parseDay(iso: string): { y: number; m: number; d: number } {
  const [y, m, d] = iso.split('-').map((part) => Number(part));
  return { y, m, d };
}

function iso(y: number, m: number, d: number): string {
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const day = Math.min(d, last);
  return new Date(Date.UTC(y, m - 1, day)).toISOString().slice(0, 10);
}

function addDays(isoDay: string, days: number): string {
  const { y, m, d } = parseDay(isoDay);
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}

/** This month's due date while it is inside grace. After that, the next month starts only inside its 7-day window. */
export function nextDueDate(today: string, dueDay: number): string {
  const { y, m } = parseDay(today);
  const thisDue = iso(y, m, dueDay);
  if (today <= addDays(thisDue, 2)) return thisDue;
  const nextMonth = m === 12 ? { y: y + 1, m: 1 } : { y, m: m + 1 };
  const nextDue = iso(nextMonth.y, nextMonth.m, dueDay);
  if (daysUntil(today, nextDue) <= 7) return nextDue;
  return thisDue;
}

export function daysUntil(today: string, due: string): number {
  const a = Date.parse(`${today}T00:00:00Z`);
  const b = Date.parse(`${due}T00:00:00Z`);
  return Math.round((b - a) / 86400000);
}

export function dueQuestState(today: string, dueDay: number, paid: boolean): DueState {
  const due = nextDueDate(today, dueDay);
  const days = daysUntil(today, due);
  if (paid && days <= 7) return 'completed';
  if (days > 7) return 'hidden';
  if (days >= 4) return 'locked';
  if (days >= 0) return 'visible';
  if (today <= addDays(due, 2)) return 'grace';
  return 'missing';
}

export function visibleDueQuests<T extends { state: DueState }>(rows: readonly T[], cap = 3): T[] {
  return rows.filter((row) => row.state === 'visible' || row.state === 'grace' || row.state === 'missing' || row.state === 'completed').slice(0, cap);
}
