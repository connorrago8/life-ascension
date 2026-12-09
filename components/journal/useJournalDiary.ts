'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { loadDiary } from '../../lib/journal/api';
import { mergeDays } from '../../lib/journal/days';
import type { DiaryDay } from '../../lib/journal/types';

export type DiaryState = { status: 'loading' | 'ready' | 'error'; today: string | null; days: DiaryDay[]; hasMore: boolean };

/** Loads the owner's private diary: the newest days first, older days on request. */
export function useJournalDiary(enabled: boolean) {
  const [state, setState] = useState<DiaryState>({ status: 'loading', today: null, days: [], hasMore: false });
  const [message, setMessage] = useState('');
  const sequence = useRef(0);

  const reload = useCallback(async () => {
    const request = ++sequence.current;
    const result = await loadDiary(null);
    if (request !== sequence.current) return;
    if (!result.ok) { setState(prev => ({ ...prev, status: 'error' })); setMessage('Your diary could not load. Nothing was changed.'); return; }
    setMessage('');
    setState(prev => {
      // A refresh replaces the newest page and keeps any older days already opened.
      const oldest = result.data.days.length ? result.data.days[result.data.days.length - 1].day : null;
      const older = oldest ? prev.days.filter(d => d.day < oldest) : prev.days;
      return { status: 'ready', today: result.data.today, days: mergeDays(older, result.data.days), hasMore: prev.days.some(d => oldest && d.day < oldest) ? prev.hasMore : result.data.has_more };
    });
  }, []);

  const loadMore = useCallback(async () => {
    const oldest = state.days.length ? state.days[state.days.length - 1].day : null;
    if (!oldest) return;
    const result = await loadDiary(oldest);
    if (!result.ok) { setMessage('Older days could not load. Try again.'); return; }
    setState(prev => ({ ...prev, days: mergeDays(prev.days, result.data.days), hasMore: result.data.has_more }));
  }, [state.days]);

  useEffect(() => { if (enabled) void reload(); }, [enabled, reload]);
  return { ...state, message, reload, loadMore };
}
