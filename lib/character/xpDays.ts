import { gameDayParts, QUEST_TIME_ZONE } from '../questStreak';

/** One confirmed XP award, from the quest ledger or a Lights Out night. */
export type XpEntry = {
  id: string;
  amount: number;
  kind: 'quest' | 'lights-out';
  /** ISO instant the XP was awarded. Used when gameDay is missing. */
  at?: string | null;
  /** Game-day date (YYYY-MM-DD) when the source already knows it, such as Lights Out. */
  gameDay?: string | null;
};

export type XpDay = {
  /** Game-day date, YYYY-MM-DD (the day starts at 5 AM America/Chicago). */
  gameDay: string;
  /** "Today", "Yesterday" or a short date like "Dec 9". */
  label: string;
  total: number;
  quests: number;
  lightsOut: boolean;
};

const DATE = /^\d{4}-\d{2}-\d{2}$/;

/** Game day for an XP entry, or null when it has no usable date. */
export function xpEntryGameDay(entry: XpEntry, timeZone: string = QUEST_TIME_ZONE): string | null {
  if (entry.gameDay && DATE.test(entry.gameDay)) return entry.gameDay;
  if (!entry.at) return null;
  const instant = new Date(entry.at);
  if (!Number.isFinite(instant.getTime())) return null;
  return gameDayParts(instant, timeZone).date;
}

function shiftDay(date: string, days: number): string {
  const [y, m, d] = date.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}

/** "Dec 9" for a calendar date, with no time-zone shift. */
export function shortDayLabel(date: string): string {
  const [y, m, d] = date.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString('en-US', { timeZone: 'UTC', month: 'short', day: 'numeric' });
}

export function dayLabel(gameDay: string, today: string): string {
  if (gameDay === today) return 'Today';
  if (gameDay === shiftDay(today, -1)) return 'Yesterday';
  return shortDayLabel(gameDay);
}

/**
 * Group XP by game day, newest day first. Only positive awards count, so a day
 * never shows a negative total. Entries with no usable date are skipped.
 */
export function groupXpByGameDay(entries: readonly XpEntry[], now: Date = new Date(), timeZone: string = QUEST_TIME_ZONE): XpDay[] {
  const today = gameDayParts(now, timeZone).date;
  const days = new Map<string, XpDay>();
  for (const entry of entries) {
    if (!Number.isFinite(entry.amount) || entry.amount <= 0) continue;
    const gameDay = xpEntryGameDay(entry, timeZone);
    if (!gameDay) continue;
    const day = days.get(gameDay) ?? { gameDay, label: dayLabel(gameDay, today), total: 0, quests: 0, lightsOut: false };
    day.total += Math.floor(entry.amount);
    if (entry.kind === 'lights-out') day.lightsOut = true; else day.quests += 1;
    days.set(gameDay, day);
  }
  return [...days.values()].sort((a, b) => (a.gameDay < b.gameDay ? 1 : a.gameDay > b.gameDay ? -1 : 0));
}

/** "+40 XP · 4 quests · Lights Out" */
export function xpDayDetail(day: XpDay): string {
  const parts: string[] = [];
  if (day.quests > 0) parts.push(`${day.quests} quest${day.quests === 1 ? '' : 's'}`);
  if (day.lightsOut) parts.push('Lights Out');
  return parts.join(' · ');
}

/** Days shown before the rest fold away. */
export const XP_DAYS_VISIBLE = 3;
