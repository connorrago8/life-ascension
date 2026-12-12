import { HABIT_BY_KEY, type HabitDef } from './config.ts';
import type { HabitState, LogResult } from './api.ts';
import { formatAmount, goalText, maxPeriodXp, tierDef } from './progress.ts';

/** What one row on the board shows. Pure so tests can check the wording. */
export type HabitRowView = {
  key: HabitState['habit_key'];
  title: string;
  tier: number;
  tierCount: number;
  /** Tier the current period runs at (can be lower than `tier` right after a tier-up). */
  periodTier: number;
  goal: string;
  progress: { done: number; goal: number };
  met: boolean;
  todayValue: number;
  todayDone: boolean;
  tierUpPending: boolean;
  next: string | null;
  xpLine: string;
  chips: { value: number; label: string }[];
  logDayOffset: number;
};

function periodNoun(habit: HabitDef, plural = false): string {
  return habit.cadence === 'month' ? (plural ? 'months' : 'month') : (plural ? 'weeks' : 'week');
}

/** Text for what unlocks the next tier. Either path works, whichever comes first. */
export function nextUnlockText(habit: HabitDef, state: Pick<HabitState, 'tier' | 'best_run' | 'habit_level'>): string | null {
  const next = habit.tiers[state.tier];
  if (!next) return null;
  const runsLeft = Math.max(0, next.unlockRun - state.best_run);
  const noun = periodNoun(habit, next.unlockRun !== 1);
  return 'Tier ' + (state.tier + 1) + ' unlocks after ' + next.unlockRun + ' ' + noun + ' in a row'
    + (runsLeft > 0 ? ' (' + runsLeft + ' to go)' : '')
    + ' or habit level ' + next.unlockHabitLevel + ' (you are level ' + state.habit_level + ').';
}

export function xpLine(habit: HabitDef, tier: number): string {
  const def = tierDef(habit, tier);
  const parts: string[] = [];
  if (def.eventXp > 0) parts.push('+' + def.eventXp + ' XP each ' + (habit.cadence === 'month' ? 'month' : 'day'));
  if (def.bonusXp > 0) parts.push('+' + def.bonusXp + ' XP when the ' + periodNoun(habit) + ' goal is met');
  return parts.join(', ') || 'No XP at this tier';
}

export function habitRowView(state: HabitState, today: string): HabitRowView {
  const habit = HABIT_BY_KEY[state.habit_key];
  const period = state.period;
  const periodTier = period?.tier ?? state.tier;
  const slotDay = habit.cadence === 'month' ? today.slice(0, 7) : today;
  const todaySlot = state.slots.find((slot) => (habit.cadence === 'month' ? slot.day.slice(0, 7) : slot.day) === slotDay);
  const logOffset = habit.key === 'sleep' ? -1 : 0;
  const sleepDay = habit.key === 'sleep' ? shiftIso(today, -1) : today;
  const sleepSlot = habit.key === 'sleep' ? state.slots.find((slot) => slot.day === sleepDay) : undefined;
  const shown = habit.key === 'sleep' ? sleepSlot : todaySlot;
  const def = tierDef(habit, periodTier);
  return {
    key: state.habit_key,
    title: habit.title,
    tier: state.tier,
    tierCount: habit.tiers.length,
    periodTier,
    goal: goalText(habit, periodTier),
    progress: { done: period?.qualified_slots ?? 0, goal: period?.goal ?? def.goal },
    met: period?.met ?? false,
    todayValue: shown?.value ?? 0,
    todayDone: shown?.qualified ?? false,
    tierUpPending: state.tier > periodTier,
    next: nextUnlockText(habit, state),
    xpLine: xpLine(habit, periodTier),
    chips: habit.quick.map((value) => ({ value, label: chipLabel(habit, value) })),
    logDayOffset: logOffset,
  };
}

export function chipLabel(habit: HabitDef, value: number): string {
  switch (habit.key) {
    case 'skill': return 'I practiced';
    case 'friends': return 'Saw a friend';
    case 'gratitude': return value === 1 ? '1 line' : value + ' lines';
    case 'savings': return value === 1 ? 'Saved something' : value + '%';
    case 'exercise': return '+' + value + ' min';
    case 'reading': return '+' + value + ' pages';
    case 'sleep': return formatAmount(habit, value);
    default: return String(value);
  }
}

export function shiftIso(day: string, delta: number): string {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + delta)).toISOString().slice(0, 10);
}

/** One line after a log. */
export function logMessage(habit: HabitDef, result: LogResult): string {
  if (result.already) return 'Already logged.';
  const xp = result.xp_awarded ?? 0;
  const parts: string[] = [];
  if (result.met_now) parts.push(habit.title + ' ' + periodNoun(habit) + ' goal met');
  else if (result.newly_qualified) parts.push('Counted for ' + habit.title);
  else if (result.qualified) parts.push('Logged for ' + habit.title);
  else parts.push('Logged. Below the ' + periodNoun(habit) + ' target, so it does not count yet');
  if (xp > 0) parts.push('+' + xp + ' XP');
  return parts.join('. ') + '.';
}

export function tierUpMessage(habit: HabitDef, tier: number): string {
  return habit.title + ' is now Tier ' + tier + ': ' + goalText(habit, tier) + '. It starts next ' + periodNoun(habit) + '.';
}

export { maxPeriodXp };
