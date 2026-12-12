import { partnerQuestWindow } from './ascension/partnerWindow.ts';

/** Quests the linked partner sent me. Titles only; nothing from anyone's journal. */
export type ReceivedRow = { id: string; title: string; status: string; due_on: string | null; quest_id: string | null; cadence?: string | null; from_user?: string | null };
export type ReceivedQuest = { id: string; title: string; questId: string | null; due: string | null; ends: string | null };

/** Open quests sent to me, still inside their grace window. Soonest due first. */
export function openReceived(rows: readonly ReceivedRow[], me: string, today: string): ReceivedQuest[] {
  const out: ReceivedQuest[] = [];
  for (const row of rows) {
    if (row.from_user === me) continue;
    if (row.status !== 'accepted' && row.status !== 'sent') continue;
    const window = partnerQuestWindow(row.due_on, row.cadence ?? 'daily', today);
    if (row.due_on && (window.state === 'expired' || window.state === 'unknown')) continue;
    out.push({ id: row.id, title: row.title, questId: row.quest_id, due: row.due_on, ends: window.ends });
  }
  return out.sort((a, b) => (a.due ?? '9999').localeCompare(b.due ?? '9999') || a.title.localeCompare(b.title));
}
