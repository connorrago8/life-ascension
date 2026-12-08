import type { DiaryDay } from './types';

/** Day recap math. Pure and local: no network, no AI. The numbers come from the saved diary rows. */
export type DayRecap = {
  entries: number;
  quests: number;
  xp: number;
  /** Quests created for yourself from entries. */
  planned: number;
  /** Quests sent to the bonded partner from entries. */
  sent: number;
  /** planned + sent */
  assigned: number;
};

export function dayRecap(day: DiaryDay | null | undefined): DayRecap {
  const completions = day?.completions ?? [];
  const assignments = day?.assignments ?? [];
  const planned = assignments.filter(a => a.kind === 'self').length;
  const sent = assignments.filter(a => a.kind === 'partner').length;
  return {
    entries: day?.entries.length ?? 0,
    quests: completions.length,
    xp: completions.reduce((sum, c) => sum + (Number.isFinite(c.xp_awarded) && c.xp_awarded > 0 ? c.xp_awarded : 0), 0),
    planned,
    sent,
    assigned: planned + sent,
  };
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** One calm line about the day. Facts first, then a short read on how the day went. */
export function recapLine(recap: DayRecap, partnerName?: string | null): string {
  if (!recap.entries && !recap.quests && !recap.assigned) return 'Nothing written yet today.';
  const parts: string[] = [];
  if (recap.entries) parts.push(plural(recap.entries, 'entry', 'entries'));
  parts.push(`${plural(recap.quests, 'quest', 'quests')} done`);
  if (recap.xp) parts.push(`+${recap.xp} XP`);
  if (recap.planned) parts.push(`${plural(recap.planned, 'quest', 'quests')} planned`);
  if (recap.sent) parts.push(`${recap.sent} sent to ${partnerName?.trim() || 'your partner'}`);
  const tone = recap.quests >= 4 ? 'A big day.' : recap.quests >= 2 ? 'A solid day.' : recap.quests === 1 ? 'One win on the board.' : recap.planned || recap.sent ? 'A plan is set.' : 'Words down for the record.';
  return `${parts.join(' · ')}. ${tone}`;
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

/** "Today", "Yesterday" or "Mon, Dec 7". Works on game-day strings, so it never shifts by time zone. */
export function dayLabel(day: string, today: string): string {
  const at = (iso: string) => Date.UTC(Number(iso.slice(0, 4)), Number(iso.slice(5, 7)) - 1, Number(iso.slice(8, 10)));
  const gap = Math.round((at(today) - at(day)) / 86400000);
  if (gap === 0) return 'Today';
  if (gap === 1) return 'Yesterday';
  const d = new Date(at(day));
  return `${WEEKDAYS[d.getUTCDay()]}, ${MONTHS[d.getUTCMonth()]} ${d.getUTCDate()}`;
}

/** Adds whole days to a game-day string. */
export function addGameDays(day: string, days: number): string {
  const d = new Date(`${day}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}
