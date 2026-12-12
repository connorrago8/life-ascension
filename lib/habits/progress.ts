import { levelFor } from '../level.ts';
import { HABIT_BY_KEY, type HabitDef, type HabitKey, type HabitTier } from './config.ts';

/** Pure rules shared by the UI. The same rules run in SQL (core_habit_apply); tests keep them in step. */

export function tierDef(habit: HabitDef, tier: number): HabitTier {
  const index = Math.min(Math.max(Math.floor(tier), 1), habit.tiers.length) - 1;
  return habit.tiers[index];
}

/** Highest tier unlocked by the best run of met periods. */
export function tierByRun(habit: HabitDef, bestRun: number): number {
  let tier = 1;
  habit.tiers.forEach((def, index) => { if (bestRun >= def.unlockRun) tier = index + 1; });
  return tier;
}

/** Highest tier unlocked by the habit's own level (same curve as the character). */
export function tierByHabitLevel(habit: HabitDef, habitXp: number): number {
  const level = levelFor(habitXp).level;
  let tier = 1;
  habit.tiers.forEach((def, index) => { if (level >= def.unlockHabitLevel) tier = index + 1; });
  return tier;
}

/** A tier never goes down. The result is the max of the current tier and both unlock paths. */
export function nextTier(habit: HabitDef, current: number, bestRun: number, habitXp: number): number {
  return Math.max(current, tierByRun(habit, bestRun), tierByHabitLevel(habit, habitXp), 1);
}

/** Does one slot's value qualify at this tier? Sleep has a ceiling. */
export function slotQualifies(habit: HabitDef, tier: number, value: number): boolean {
  const def = tierDef(habit, tier);
  if (!Number.isFinite(value) || value < def.amount) return false;
  return habit.maxAmount === null || value <= habit.maxAmount;
}

/** XP a qualifying slot pays: event XP for the first `goal` slots, plus the bonus on the slot that meets the period. */
export function slotXp(habit: HabitDef, tier: number, qualifiedBefore: number): { event: number; bonus: number } {
  const def = tierDef(habit, tier);
  const index = qualifiedBefore + 1;
  const event = index <= def.goal ? def.eventXp : 0;
  const bonus = index === def.goal ? def.bonusXp : 0;
  return { event, bonus };
}

/** Combine manual logs in one slot. Sum for minutes and pages, best value for the rest. */
export function combineManual(habit: HabitDef, current: number, added: number): number {
  const total = habit.slotMode === 'sum' ? current + added : Math.max(current, added);
  return Math.min(total, 100000);
}

/** Slot value is the larger of the manual value and the auto-tracked value. Never added together. */
export function slotValue(manual: number, auto: number): number {
  return Math.max(manual, auto);
}

/** XP a habit pays at most in one period at a tier. */
export function maxPeriodXp(habit: HabitDef, tier: number): number {
  const def = tierDef(habit, tier);
  return def.goal * def.eventXp + def.bonusXp;
}

/** The run a period adds: continues only when the previous period was met. */
export function nextRun(currentRun: number, previousMet: boolean): number {
  return previousMet ? currentRun + 1 : 1;
}

export function habitFor(key: string): HabitDef | null {
  return (HABIT_BY_KEY as Record<string, HabitDef | undefined>)[key] ?? null;
}

/** Text helpers for the card. */
export function formatAmount(habit: HabitDef, amount: number): string {
  switch (habit.unit) {
    case 'minutes': return amount + ' min';
    case 'hours': return Number.isInteger(amount / 60) ? amount / 60 + ' h' : (amount / 60).toFixed(1) + ' h';
    case 'pages': return amount + (amount === 1 ? ' page' : ' pages');
    case 'lines': return amount + (amount === 1 ? ' line' : ' lines');
    case 'sessions': return amount === 1 ? '1 practice' : amount + ' practices';
    case 'hangouts': return amount === 1 ? '1 hangout' : amount + ' hangouts';
    case 'percent': return amount === 1 ? 'any amount' : amount + '% of income';
  }
}

/** "10 min on 3 days" / "any amount this month". */
export function goalText(habit: HabitDef, tier: number): string {
  const def = tierDef(habit, tier);
  if (habit.key === 'savings') return 'Save ' + formatAmount(habit, def.amount) + ' this month';
  if (habit.key === 'skill') return def.goal === 1 ? 'Practice once this week' : 'Practice ' + def.goal + ' times this week';
  if (habit.key === 'friends') return def.goal === 1 ? 'See a friend once this week' : 'See friends ' + def.goal + ' times this week';
  if (habit.key === 'sleep') return formatAmount(habit, def.amount) + (habit.maxAmount ? ' to ' + habit.maxAmount / 60 + ' h' : '') + ' on ' + def.goal + ' nights';
  if (habit.key === 'gratitude') return formatAmount(habit, def.amount) + ' on ' + def.goal + ' nights';
  return formatAmount(habit, def.amount) + ' on ' + def.goal + ' days';
}

export function periodWord(habit: HabitDef): 'week' | 'month' { return habit.cadence; }
export type { HabitKey };
