'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { CompanionView } from './CompanionHome';
import { supabase } from '../../../lib/supabase';

export function useCompanionBoard() {
  const [board, setBoard] = useState<CompanionView | null>(null);
  const [ready, setReady] = useState(false);
  const [message, setMessage] = useState('');

  const sequence = useRef(0);
  const reload = useCallback(async () => {
    const request = ++sequence.current;
    try {
      const client = supabase();
      const { data: authData, error: authError } = await client.auth.getUser();
      if (request !== sequence.current) return;
      if (authError || !authData.user) {
        setBoard(null);
        setReady(true);
        return;
      }
      const { data, error } = await client.rpc('companion_state');
      if (request !== sequence.current) return;
      if (error) {
        setMessage("Couldn't load this right now. Your progress hasn't been changed.");
        setReady(true);
        return;
      }
      setBoard(data as CompanionView);
      setReady(true);
    } catch {
      if (request !== sequence.current) return;
      setMessage("Couldn't load this right now. Your progress hasn't been changed.");
      setReady(true);
    }
  }, []);

  useEffect(() => {
    const refresh = () => { if (!document.hidden) void reload(); };
    refresh();
    window.addEventListener('focus', refresh);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      sequence.current += 1;
      window.removeEventListener('focus', refresh);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [reload]);
  return { board, ready, message, setMessage, reload };
}
