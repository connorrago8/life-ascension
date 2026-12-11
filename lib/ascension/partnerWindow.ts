import { dueDayKey } from '../dueDayKey.ts';
import { weekStart } from '../questStreak.ts';
import { shiftDate } from './dates.ts';

export const PARTNER_GRACE_DAYS = 7;

export function partnerQuestWindow(value: string | null | undefined, cadence: string | null | undefined, today: string): { state: 'unknown' | 'upcoming' | 'current' | 'expired'; opens: string | null; ends: string | null } {
  const due = dueDayKey(value);
  if (!due) return { state: 'unknown' as const, opens: null, ends: null };
  const opens = cadence === 'weekly' ? weekStart(due) : due;
  const ends = shiftDate(due, PARTNER_GRACE_DAYS);
  const state = today < opens ? 'upcoming' : today > ends ? 'expired' : 'current';
  return { state, opens, ends };
}

export function partnerWindowLabel(window: ReturnType<typeof partnerQuestWindow>): string {
  if (window.state === 'unknown') return 'Date not set';
  if (window.state === 'upcoming') return `Opens ${window.opens}`;
  if (window.state === 'expired') return `Window ended ${window.ends}`;
  return `Available through ${window.ends}`;
}
