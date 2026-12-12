import { HABIT_KEYS, type HabitKey } from './config.ts';

/** Shapes returned by public.core_habits_state / core_habits_log / core_habits_evaluate. */
export type TierRow = { tier: number; amount: number; goal: number; event_xp: number; bonus_xp: number; unlock_run: number; unlock_habit_level: number };
export type PeriodRow = { start: string; tier: number; amount: number; goal: number; max_amount: number | null; qualified_slots: number; met: boolean; xp_awarded: number };
export type SlotRow = { day: string; value: number; qualified: boolean; source: string | null };
export type HabitState = {
  habit_key: HabitKey; title: string; cadence: 'week' | 'month';
  tier: number; current_run: number; best_run: number; habit_xp: number; habit_level: number;
  period: PeriodRow | null; slots: SlotRow[]; tiers: TierRow[];
};
export type HabitsState = { today: string; habits: HabitState[] };
export type LogResult = {
  ok: boolean; already?: boolean; xp_awarded: number; event_xp?: number; bonus_xp?: number;
  qualified?: boolean; newly_qualified?: boolean; met_now?: boolean; period_met?: boolean;
  qualified_slots?: number; goal?: number; tier?: number; period_tier?: number; tier_up?: boolean; run?: number; value?: number;
};
export type EvaluateResult = { xp_awarded: number; tier_ups: string[] };

const KEYS = new Set<string>(HABIT_KEYS);
const num = (value: unknown): number => (typeof value === 'number' && Number.isFinite(value) ? value : 0);

export function parseHabitsState(data: unknown): HabitsState | null {
  if (!data || typeof data !== 'object') return null;
  const raw = data as { today?: unknown; habits?: unknown };
  if (typeof raw.today !== 'string' || !Array.isArray(raw.habits)) return null;
  const habits: HabitState[] = [];
  for (const item of raw.habits) {
    if (!item || typeof item !== 'object') continue;
    const h = item as Record<string, unknown>;
    if (typeof h.habit_key !== 'string' || !KEYS.has(h.habit_key)) continue;
    habits.push({
      habit_key: h.habit_key as HabitKey,
      title: String(h.title ?? h.habit_key),
      cadence: h.cadence === 'month' ? 'month' : 'week',
      tier: Math.max(1, num(h.tier)), current_run: num(h.current_run), best_run: num(h.best_run),
      habit_xp: num(h.habit_xp), habit_level: Math.max(1, num(h.habit_level)),
      period: h.period && typeof h.period === 'object' ? (h.period as PeriodRow) : null,
      slots: Array.isArray(h.slots) ? (h.slots as SlotRow[]) : [],
      tiers: Array.isArray(h.tiers) ? (h.tiers as TierRow[]) : [],
    });
  }
  return { today: raw.today, habits };
}
