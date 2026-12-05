import { weekStart } from '../questStreak.ts';
import { questCategory, type BoardStatus } from './board.ts';
import { placeOccurrence, type BoardPlace, type QuestCadence } from './missedBoard.ts';

export type CategoryQuestInput = {
  id: string;
  title: string;
  domain: string;
  cadence?: string | null;
  quest_type?: string | null;
};

export type CategoryInstanceInput = {
  id: string;
  quest_id: string;
  due_date: string;
  status: string;
};

export type CategoryQuestRow = {
  key: string;
  title: string;
  due: string | null;
  status: BoardStatus;
  instanceId: string | null;
  questId: string;
  couple: false;
  kind: 'quest';
  category: ReturnType<typeof questCategory>;
  cadence: QuestCadence;
  place: BoardPlace;
};

/** Date columns sometimes arrive as ISO timestamps. Compare the calendar day only. */
export function dueDayKey(value: string | null | undefined): string | null {
  if (!value) return null;
  const key = value.slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(key) ? key : null;
}

export function confirmedRowToken(key: string, due: string | null): string {
  return `${key}|${due ?? ''}`;
}

/** A confirmed completion stays off the board when a later load is cancelled or fails. */
export function dropConfirmedRows<T extends { key: string; due: string | null }>(
  rows: readonly T[],
  confirmed: ReadonlySet<string>,
): T[] {
  return rows.filter((row) => !confirmed.has(confirmedRowToken(row.key, row.due)));
}

/**
 * Rows for the adventurer category board. A repeating quest whose current
 * period is completed is never shown as available. When `periodComplete` is
 * false, a missing current instance was not proven absent, so it is omitted
 * instead of opened.
 */
export function buildCategoryRows(input: {
  quests: readonly CategoryQuestInput[];
  instances: readonly CategoryInstanceInput[];
  today: string;
  periodComplete?: boolean;
}): CategoryQuestRow[] {
  const periodComplete = input.periodComplete !== false;
  const week = weekStart(input.today);
  const rows: CategoryQuestRow[] = [];
  for (const quest of input.quests) {
    const cadence: QuestCadence = quest.cadence === 'daily' || quest.cadence === 'weekly' ? quest.cadence : 'once';
    const own = input.instances.filter((instance) => instance.quest_id === quest.id && instance.status !== 'dismissed');
    const currentDue = cadence === 'daily' ? input.today : cadence === 'weekly' ? week : null;
    const period = currentDue == null
      ? null
      : own.find((instance) => dueDayKey(instance.due_date) === currentDue) ?? null;
    if (cadence !== 'once' && period?.status === 'completed') continue;
    if (cadence !== 'once' && !period && !periodComplete) continue;
    const open = cadence === 'once'
      ? own.find((instance) => instance.status === 'available' || instance.status === 'deferred') ?? null
      : period;
    if (cadence === 'once' && !open) continue;
    const due = cadence === 'once' ? dueDayKey(open?.due_date) : currentDue;
    const status: BoardStatus = open?.status === 'completed' || open?.status === 'deferred' ? open.status : 'available';
    let place = placeOccurrence({ cadence, due, today: input.today, status });
    if (quest.quest_type === 'goal' && due && due > input.today && status === 'available') place = 'current';
    if (place === 'history') continue;
    rows.push({
      key: `quest:${quest.id}`,
      title: quest.title,
      due,
      status,
      instanceId: open?.id ?? null,
      questId: quest.id,
      couple: false,
      kind: 'quest',
      category: questCategory({ title: quest.title, domain: quest.domain }),
      cadence,
      place,
    });
  }
  return rows;
}
