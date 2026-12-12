'use client';

import { useCallback, useEffect, useState } from 'react';
import { supabase } from '../../lib/supabase';
import { completeMessage, parseBoard, parseComplete, type ChoreBoard } from '../../lib/chores/board';

export type ChoreData =
  | { status: 'loading' }
  | { status: 'signed-out' }
  | { status: 'unlinked' }
  | { status: 'error'; message: string }
  | { status: 'ready'; board: ChoreBoard };

/** Reads the board and runs claim / release / finish. The RPCs decide everything about XP and the week. */
export function useChoreBoard() {
  const [data, setData] = useState<ChoreData>({ status: 'loading' });
  const [busyId, setBusyId] = useState<string | null>(null);
  const [notice, setNotice] = useState('');

  const load = useCallback(async () => {
    try {
      const client = supabase();
      const { data: auth } = await client.auth.getUser();
      if (!auth.user) { setData({ status: 'signed-out' }); return; }
      const { data: raw, error } = await client.rpc('chore_board');
      if (error) {
        setData(/companion connection required/i.test(error.message)
          ? { status: 'unlinked' }
          : { status: 'error', message: 'The chore board could not load. Try again.' });
        return;
      }
      const board = parseBoard(raw);
      setData(board ? { status: 'ready', board } : { status: 'error', message: 'The chore board could not load. Try again.' });
    } catch {
      setData({ status: 'error', message: 'The chore board could not load. Try again.' });
    }
  }, []);
  useEffect(() => { void load(); }, [load]);

  const act = useCallback(async (rpc: 'chore_claim' | 'chore_release' | 'chore_complete', itemId: string) => {
    setBusyId(itemId);
    setNotice('');
    try {
      const { data: raw, error } = await supabase().rpc(rpc, { p_item: itemId });
      if (error) {
        setNotice(/already claimed/i.test(error.message) ? 'Your partner already claimed that one.'
          : /reset/i.test(error.message) ? 'The board just reset. Showing the new week.'
          : 'That did not save. Try again.');
      } else if (rpc === 'chore_complete') {
        const result = parseComplete(raw);
        if (result) setNotice(completeMessage(result));
      }
    } finally {
      await load();
      setBusyId(null);
    }
  }, [load]);

  return { data, busyId, notice, reload: load, claim: (id: string) => act('chore_claim', id), release: (id: string) => act('chore_release', id), finish: (id: string) => act('chore_complete', id) };
}
