import { QUEST_TIME_ZONE, gameDayParts, localParts, weekStart } from '../questStreak.ts';

/** The chore board runs Monday 05:00 to the next Monday 05:00 in the couple's game-day time zone. */
export type ChoreWeek = { weekStart: string; nextWeekStart: string; resetsAt: Date };

function addDays(date: string, days: number): string {
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** The instant of 05:00 local on a calendar date. Searches the UTC hours that can hold it, so DST is handled. */
export function localFiveAm(date: string, timeZone: string = QUEST_TIME_ZONE): Date {
  for (let hour = 3; hour <= 13; hour += 1) {
    const candidate = new Date(`${date}T${String(hour).padStart(2, '0')}:00:00Z`);
    const parts = localParts(candidate, timeZone);
    if (parts.date === date && parts.minutes === 5 * 60) return candidate;
  }
  throw new Error(`No 05:00 on ${date} in ${timeZone}`);
}

/** Which board week an instant belongs to. 04:59 Monday is still last week; 05:00 Monday is the new one. */
export function choreWeek(instant: Date, timeZone: string = QUEST_TIME_ZONE): ChoreWeek {
  const start = weekStart(gameDayParts(instant, timeZone).date);
  const next = addDays(start, 7);
  return { weekStart: start, nextWeekStart: next, resetsAt: localFiveAm(next, timeZone) };
}

/** True while a board's week_start is still the live week, so its chores can be claimed and finished. */
export function isLiveWeek(boardWeekStart: string, instant: Date, timeZone: string = QUEST_TIME_ZONE): boolean {
  return choreWeek(instant, timeZone).weekStart === boardWeekStart;
}

/** "3d 4h", "5h 12m" or "under 1m" until the board resets. */
export function resetCountdown(now: Date, resetsAt: Date): string {
  const minutes = Math.max(0, Math.floor((resetsAt.getTime() - now.getTime()) / 60000));
  if (minutes < 1) return 'under 1m';
  const days = Math.floor(minutes / 1440);
  const hours = Math.floor((minutes % 1440) / 60);
  const rest = minutes % 60;
  if (days > 0) return `${days}d ${hours}h`;
  if (hours > 0) return `${hours}h ${rest}m`;
  return `${rest}m`;
}
