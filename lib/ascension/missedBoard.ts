import { shiftDate } from './dates.ts';
import { gameDayParts, weekStart } from '../questStreak.ts';
import { streakXp } from '../questStreak.ts';

/** Today and the previous two game days. A game day starts at 05:00 America/Chicago. */
export const COMPLETION_WINDOW_DAYS = 2;

export type QuestCadence = 'daily' | 'weekly' | 'once';
export type InstanceStatus = 'available' | 'completed' | 'deferred' | 'dismissed';
export type BoardPlace = 'current' | 'upcoming' | 'missed' | 'history';

export function completionWindowStart(today: string): string {
  return shiftDate(today, -COMPLETION_WINDOW_DAYS);
}

/** True when `due` is today or one of the previous two game days. */
export function insideCompletionWindow(due: string, today: string): boolean {
  return due <= today && due >= completionWindowStart(today);
}

/**
 * Where one occurrence belongs on the phone board.
 * Repeating quests only keep the current day or week. Older occurrences stay
 * in history and are not shown as overdue. A one-off stays completable through
 * day 2 and moves to Missed on day 3.
 */
export function placeOccurrence(input: {
  cadence: QuestCadence;
  due: string | null;
  today: string;
  status: InstanceStatus;
}): BoardPlace {
  if (input.status === 'completed' || input.status === 'dismissed') return 'history';
  const due = input.due;
  if (input.cadence === 'daily') return due === input.today ? 'current' : 'history';
  if (input.cadence === 'weekly') return due === weekStart(input.today) ? 'current' : 'history';
  if (!due || due > input.today) return 'upcoming';
  if (insideCompletionWindow(due, input.today)) return 'current';
  return 'missed';
}

export function showsCompleteButton(place: BoardPlace, status: InstanceStatus): boolean {
  return place === 'current' && status === 'available';
}

export type MissedRow = {
  id: string;
  title: string;
  due: string;
  status: InstanceStatus;
  fromCompanion: boolean;
};

export function missedRows<T extends MissedRow>(rows: readonly T[], today: string): T[] {
  return rows.filter((row) => placeOccurrence({
    cadence: 'once', due: row.due, today, status: row.status,
  }) === 'missed');
}

/** Reschedule does not award XP and does not delete the row. */
export function rescheduleMissed(row: MissedRow, nextDate: string, today: string): MissedRow & { xpAwarded: number } {
  const due = nextDate || today;
  return { ...row, due, status: 'available', xpAwarded: 0 };
}

/** Dismiss is a status flag. The history row stays. */
export function dismissMissed(row: MissedRow): MissedRow & { deleted: false; xpAwarded: number } {
  return { ...row, status: 'dismissed', deleted: false, xpAwarded: 0 };
}

/** The existing completion path pays once. A second completion pays 0. */
export function payOnce(alreadyPaid: boolean, firstOfDay = true): number {
  if (alreadyPaid) return 0;
  return streakXp(10, 0, firstOfDay);
}

/** Izzy sees only the notice on a quest she assigned. Other rows stay private. */
export function companionNoticeVisible(input: {
  viewer: 'owner' | 'companion' | 'other';
  fromCompanion: boolean;
  notice: 'missed' | 'rescheduled' | null;
}): string | null {
  if (!input.fromCompanion || !input.notice) return null;
  if (input.viewer !== 'owner' && input.viewer !== 'companion') return null;
  return input.notice;
}

/** Game day used by the board. 04:59 Chicago stays on the previous day. */
export function boardGameDay(instant: Date): string {
  return gameDayParts(instant).date;
}
