/** Shapes returned by the private journal diary RPCs (journal_diary and the journal_entry_* writers). */
export type DiaryEntry = { id: string; body: string; created_at: string; edited_at: string | null };
export type DiaryCompletion = { entry_id: string | null; quest_title: string; xp_awarded: number };
export type DiaryAssignment = { entry_id: string | null; kind: 'self' | 'partner'; title: string };
export type DiaryDay = { day: string; entries: DiaryEntry[]; completions: DiaryCompletion[]; assignments: DiaryAssignment[] };
export type DiaryPage = { today: string; days: DiaryDay[]; has_more: boolean };

export type AssignKind = 'self' | 'partner';
export type AssignmentSuggestion = {
  /** Stable per kind and title, so a repeat suggestion is the same row. */
  id: string;
  kind: AssignKind;
  title: string;
  domain: string;
  /** 0 = the current game day, 1 = the next game day. */
  dayOffset: 0 | 1;
};
