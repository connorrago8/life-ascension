import { supabase } from '../supabase';

export type Plan = { id: string; title: string; date: string; time: string | null; shared: boolean; mine: boolean; mark: 'done' | 'skipped' | null; xp: number | null };
export type PlansState = { today: string; xpDidIt: number; plans: Plan[] };
export type NewPlan = { title: string; date: string; time: string | null; shared: boolean };
type Result<T> = { ok: true; data: T } | { ok: false; message: string };

async function call<T>(fn: string, args?: Record<string, unknown>): Promise<Result<T>> {
  try {
    const { data, error } = await supabase().rpc(fn, args);
    if (error) return { ok: false, message: error.message };
    return { ok: true, data: data as T };
  } catch {
    return { ok: false, message: 'Network trouble. Nothing was changed.' };
  }
}

export const loadPlans = () => call<PlansState>('plans_upcoming');
export const addPlans = (items: NewPlan[]) => call<{ added: number; already: number }>('plans_add', { p_items: items });
export const markPlan = (id: string, status: 'done' | 'skipped') => call<{ status: string; xpAwarded: number; already: boolean }>('plan_mark', { p_plan: id, p_status: status });
export const cancelPlan = (id: string) => call<boolean>('plan_cancel', { p_plan: id });

/** Fired after any plan change so every plan card on the page reloads. */
export const PLANS_CHANGED = 'la-plans-changed';
export const announcePlansChanged = () => { if (typeof window !== 'undefined') window.dispatchEvent(new Event(PLANS_CHANGED)); };

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
/** "Today", "Tomorrow", or "Sat, Dec 19". Works on game-day strings. */
export function planDayLabel(day: string, today: string): string {
  const at = (s: string) => Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10));
  const gap = Math.round((at(day) - at(today)) / 86400000);
  if (gap === 0) return 'Today';
  if (gap === 1) return 'Tomorrow';
  if (gap === -1) return 'Yesterday';
  const d = new Date(at(day));
  return `${WEEKDAYS[d.getUTCDay()]}, ${MONTHS[d.getUTCMonth()]} ${d.getUTCDate()}`;
}
export function timeLabel(time: string | null): string {
  if (!time) return '';
  const [h, m] = time.split(':').map(Number);
  return `${((h + 11) % 12) + 1}${m ? ':' + String(m).padStart(2, '0') : ''}${h < 12 ? 'am' : 'pm'}`;
}
