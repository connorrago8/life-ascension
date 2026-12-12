import { dueDayKey } from '../dueDayKey.ts';
import { weekStart } from '../questStreak.ts';
import { questCategory, type BoardStatus } from './board.ts';
import { placeOccurrence, type BoardPlace, type QuestCadence } from './missedBoard.ts';

import { partnerQuestWindow } from './partnerWindow.ts';

export { dueDayKey };

export type CategoryQuestInput = {
  id: string;
  title: string;
  domain: string;
  cadence?: string | null;
  quest_type?: string | null;
  companion_one_shot?: boolean | null;
  scheduled_for?: string | null;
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
  graceUntil?: string;
  /** Sent by the linked partner. Always shown on the main board, never capped. */
  fromPartner?: true;
};

export function confirmedRowToken(key: string, due: string | null): string {
  return `${key}|${due ?? ''}`;
}

/** A confirmed completion stays off the board when a later load is cancelled or fails. */
export function dropConfirmedRows<T extends { key: string; due: string | null; completionPeriod?: string }>(
  rows: readonly T[],
  confirmed: ReadonlySet<string>,
): T[] {
  return rows.filter((row) => !confirmed.has(confirmedRowToken(row.key, row.completionPeriod ?? row.due)));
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
    // Partner-assigned daily/weekly quests are single occurrences. The
    // ensure RPC deliberately returns their original instance, not today's
    // instance. Never synthesize a new row or resurrect a completed assignment.
    if (quest.companion_one_shot) {
      const scheduled = dueDayKey(quest.scheduled_for);
      const originalDue = scheduled && cadence === 'weekly' ? weekStart(scheduled) : scheduled;
      const original = originalDue
        ? own.find((instance) => dueDayKey(instance.due_date) === originalDue)
        : own.find((instance) => instance.status === 'available' || instance.status === 'deferred');
      if (!original || (original.status !== 'available' && original.status !== 'deferred')) continue;
      const due = dueDayKey(original.due_date);
      if (!due) continue;
      const window = partnerQuestWindow(scheduled ?? due, cadence, input.today);
      if (window.state === 'expired' || window.state === 'unknown') continue;
      const place: BoardPlace = window.state;
      rows.push({
        key: `quest:${quest.id}`, title: quest.title, due, status: original.status,
        instanceId: original.id, questId: quest.id, couple: false, kind: 'quest',
        category: questCategory({ title: quest.title, domain: quest.domain }), cadence, place,
        graceUntil: window.ends ?? undefined,
        fromPartner: true,
      });
      continue;
    }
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

/** Merge parallel reads without letting an older open-only response undo a completion. */
export function mergeCategoryInstances(reads: readonly (readonly CategoryInstanceInput[])[]): CategoryInstanceInput[] {
  const byId = new Map<string, CategoryInstanceInput>();
  for (const rows of reads) {
    for (const row of rows) {
      if (!row.id) continue;
      const previous = byId.get(row.id);
      if (previous?.status === 'completed' || previous?.status === 'dismissed') continue;
      byId.set(row.id, row);
    }
  }
  return [...byId.values()];
}
