'use client';

import { useCallback, useEffect, useState } from 'react';
import { supabase } from '../../lib/supabase';
import {
  burstLevel, completeMessage, parseBoard, parseComplete, undoMessage, type BurstLevel, type ChoreBoard,
} from '../../lib/chores/board';

export type ChoreData =
  | { status: 'loading' }
  | { status: 'signed-out' }
  | { status: 'unlinked' }
  | { status: 'error'; message: string }
  | { status: 'ready'; board: ChoreBoard };

export type Burst = { key: number; itemId: string; level: BurstLevel };

type Rpc = 'chore_claim' | 'chore_release' | 'chore_complete' | 'chore_undo' | 'chore_thank';

/** Reads the board and runs claim / release / finish / undo / thank. The RPCs decide everything about XP and the week. */
export function useChoreBoard() {
  const [data, setData] = useState<ChoreData>({ status: 'loading' });
  const [busyId, setBusyId] = useState<string | null>(null);
  const [notice, setNotice] = useState('');
  const [burst, setBurst] = useState<Burst | null>(null);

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

  const act = useCallback(async (rpc: Rpc, itemId: string, args: Record<string, unknown> = {}) => {
    setBusyId(itemId);
    setNotice('');
    try {
      const { data: raw, error } = await supabase().rpc(rpc, { p_item: itemId, ...args });
      if (error) {
        setNotice(/already claimed/i.test(error.message) ? 'Your partner already claimed that one.'
          : /reset/i.test(error.message) ? 'The board just reset. Showing the new week.'
          : /too late/i.test(error.message) ? 'It is too late to undo that one.'
          : 'That did not save. Try again.');
      } else if (rpc === 'chore_complete') {
        const result = parseComplete(raw);
        if (result) {
          setNotice(completeMessage(result));
          const level = burstLevel(result);
          if (level) setBurst({ key: Date.now(), itemId, level });
        }
      } else if (rpc === 'chore_undo') {
        const back = raw && typeof raw === 'object' ? Number((raw as Record<string, unknown>).xp_reversed) : 0;
        setNotice(undoMessage(Number.isFinite(back) ? back : 0));
      }
    } finally {
      await load();
      setBusyId(null);
    }
  }, [load]);

  return {
    data, busyId, notice, burst, reload: load,
    claim: (id: string) => act('chore_claim', id),
    release: (id: string) => act('chore_release', id),
    finish: (id: string) => act('chore_complete', id),
    undo: (id: string) => act('chore_undo', id),
    thank: (id: string, on: boolean) => act('chore_thank', id, { p_on: on }),
  };
}
