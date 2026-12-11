/**
 * Display-only streak for one recurring quest.
 * Counted from that person's own completed due dates. It does not feed XP,
 * the global day streak, or the streak shield.
 *
 * The current period counts when it is completed. If it is still open, a run
 * that ended on the previous period still counts. A missed period resets it.
 * Periods in `unknownPeriods` have no evidence. They are skipped, so the run stays.
 */

export type RowCadence = 'daily' | 'weekly' | 'once';
export type RowAccent = 'cyan' | 'magenta' | 'gold' | 'muted';

function addDays(date: string, days: number): string {
  const next = new Date(`${date}T12:00:00Z`);
  next.setUTCDate(next.getUTCDate() + days);
  return next.toISOString().slice(0, 10);
}

export function questRowStreak(
  cadence: RowCadence,
  completedPeriods: Iterable<string>,
  currentPeriod: string,
  unknownPeriods: Iterable<string> = [],
): number {
  if (cadence === 'once' || !/^\d{4}-\d{2}-\d{2}$/.test(currentPeriod)) return 0;
  const step = cadence === 'weekly' ? 7 : 1;
  const done = new Set(completedPeriods);
  const unknown = new Set(unknownPeriods);
  let cursor = done.has(currentPeriod) || unknown.has(currentPeriod) ? currentPeriod : addDays(currentPeriod, -step);
  let count = 0;
  let steps = 0;
  while (steps < 4000) {
    steps += 1;
    if (done.has(cursor)) { count += 1; cursor = addDays(cursor, -step); continue; }
    if (unknown.has(cursor)) { cursor = addDays(cursor, -step); continue; }
    break;
  }
  return count;
}

/** Thin accent only. Partner and Together share cyan and win over cadence. */
export function rowAccent(input: { partner?: boolean; together?: boolean; cadence: RowCadence; dueToday?: boolean }): RowAccent {
  if (input.partner || input.together) return 'cyan';
  if (input.cadence === 'weekly') return 'gold';
  if (input.cadence === 'daily' || input.dueToday) return 'magenta';
  return 'muted';
}
