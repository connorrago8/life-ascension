import { supabase } from '../supabase';
import type { AssignmentSuggestion, DiaryPage } from './types';

/** Thin typed wrappers over the private diary RPCs. Each returns data or an error message, never throws. */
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

export const loadDiary = (before: string | null, limit = 14) => call<DiaryPage>('journal_diary', { p_before: before, p_limit: limit });
export const saveEntry = (body: string) => call<{ id: string; game_day: string }>('journal_entry_save', { p_body: body });
export const updateEntry = (id: string, body: string) => call<{ id: string }>('journal_entry_update', { p_id: id, p_body: body });
export const deleteEntry = (id: string) => call<boolean>('journal_entry_delete', { p_id: id });
export const completeQuest = (entry: string, questId: string, due: string) =>
  call<{ quest_completion_confirmed?: boolean; xp_awarded?: number; journal_recorded?: boolean }>('journal_entry_complete_quest', { p_entry: entry, p_quest_id: questId, p_due_date: due });

export function assign(entry: string, s: AssignmentSuggestion, due: string) {
  return s.kind === 'self'
    ? call<{ quest_id: string }>('journal_entry_assign_self', { p_entry: entry, p_title: s.title, p_domain: s.domain, p_date: due })
    : call<{ companion_quest_id: string }>('journal_entry_assign_partner', { p_entry: entry, p_title: s.title, p_due: due });
}
