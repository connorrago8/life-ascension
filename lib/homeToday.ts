/**
 * Read-only "Today" glance for the Home screen. Counts what is left and done
 * today without creating instances (the Quests board owns ensure/complete).
 */
import { dueDayKey } from './dueDayKey.ts';
import { dailyBoardIds, gameDayParts, weekStart, weeklyVisible } from './questStreak.ts';

import { partnerQuestWindow } from './ascension/partnerWindow.ts';

export type GlanceQuest = {
  id: string;
  cadence: string | null;
  quest_type: string | null;
  scheduled_for: string | null;
  companion_one_shot?: boolean | null;
  fixed_reveal?: boolean | null;
  weekly_weekday?: number | null;
};
export type GlanceInstance = { quest_id: string; due_date: string; status: string };
export type TodayGlance = { left: number; done: number };
/** When given, the glance mirrors the Quest board. `minutesOfDay` is minutes since 05:00 on the game day. */
export type GlanceBoard = { userId: string; minutesOfDay: number };

/** America/Chicago game day. The day starts at 05:00, so 01:00 still belongs to yesterday. */
export function chicagoToday(now: Date = new Date()): string {
  return gameDayParts(now).date;
}

export function todayGlance(quests: readonly GlanceQuest[], instances: readonly GlanceInstance[], today: string, board?: GlanceBoard): TodayGlance {
  let left = 0;
  let done = 0;
  const onBoard = board
    ? dailyBoardIds(board.userId, today, quests.filter((quest) => quest.cadence === 'daily' && !quest.companion_one_shot && quest.quest_type !== 'goal' && !(quest.scheduled_for && quest.scheduled_for > today)).map((quest) => quest.id))
    : null;
  for (const quest of quests) {
    const mine = instances.filter((instance) => instance.quest_id === quest.id);
    if (quest.companion_one_shot) {
      const scheduled = dueDayKey(quest.scheduled_for);
      const originalDue = scheduled && quest.cadence === 'weekly' ? weekStart(scheduled) : scheduled;
      const original = mine.find(instance => dueDayKey(instance.due_date) === originalDue);
      if (original?.status === 'completed' && originalDue === today) done += 1;
      if (original?.status === 'available' && partnerQuestWindow(scheduled, quest.cadence, today).state === 'current') left += 1;
      continue;
    }
    if (quest.cadence === 'daily' && quest.quest_type !== 'goal') {
      if (quest.scheduled_for && quest.scheduled_for > today) continue;
      const todays = mine.find((instance) => dueDayKey(instance.due_date) === today);
      // Off-board daily quests still count when done, but are not "left".
      if (todays?.status === 'completed') done += 1;
      else if ((!todays || todays.status === 'available') && (!onBoard || onBoard.has(quest.id))) left += 1;
      continue;
    }
    if (quest.cadence === 'weekly' && board) {
      const week = mine.find((instance) => dueDayKey(instance.due_date) === weekStart(today));
      const reveal = quest.fixed_reveal ? { fixedReveal: true, weekday: quest.weekly_weekday } : undefined;
      if (week?.status === 'available' && weeklyVisible(board.userId, quest.id, today, board.minutesOfDay, false, reveal)) left += 1;
      continue;
    }
    for (const instance of mine) {
      const due = dueDayKey(instance.due_date);
      if (instance.status === 'completed') { if (due === today) done += 1; continue; }
      if (instance.status === 'available' && due != null && due <= today) left += 1;
    }
  }
  return { left, done };
}

export function todayGlanceLabel(glance: TodayGlance): string {
  if (glance.left === 0 && glance.done === 0) return 'No quests due today';
  if (glance.left === 0) return `All done · ${glance.done} completed`;
  return `${glance.left} left · ${glance.done} done`;
}
