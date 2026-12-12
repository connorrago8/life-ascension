'use client';

import { useCallback, useEffect, useState } from 'react';
import { supabase } from '../../lib/supabase';
import { parseHouse, type HouseState, type RoomId, type Rot } from '../../lib/house/house';

export type HouseData =
  | { status: 'loading' } | { status: 'signed-out' } | { status: 'unlinked' }
  | { status: 'error'; message: string } | { status: 'ready'; house: HouseState };

const friendly = (m: string) =>
  /not enough/i.test(m) ? 'Not enough home tokens yet. Finish a chore to earn more.'
  : /not unlocked/i.test(m) ? 'That one is still locked.'
  : /already there/i.test(m) ? 'Something is already in that spot.'
  : /outside/i.test(m) ? 'That spot is outside the room.'
  : /wall/i.test(m) ? 'Wall pieces go on the wall row.'
  : /floor/i.test(m) ? 'That goes on the floor.'
  : /owner/i.test(m) ? 'Only Izzy can change her house.'
  : 'That did not save. Try again.';

/** Loads the house and runs the owner-checked RPCs. The server decides everything. */
export function useHouse() {
  const [data, setData] = useState<HouseData>({ status: 'loading' });
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');

  const load = useCallback(async () => {
    try {
      const client = supabase();
      const { data: auth } = await client.auth.getUser();
      if (!auth.user) { setData({ status: 'signed-out' }); return; }
      const { data: raw, error } = await client.rpc('house_state');
      if (error) {
        setData(/companion connection required/i.test(error.message) ? { status: 'unlinked' } : { status: 'error', message: 'The house could not load. Try again.' });
        return;
      }
      const house = parseHouse(raw);
      setData(house ? { status: 'ready', house } : { status: 'error', message: 'The house could not load. Try again.' });
    } catch {
      setData({ status: 'error', message: 'The house could not load. Try again.' });
    }
  }, []);
  useEffect(() => { void load(); }, [load]);
  // Chores finished or undone on the chore board change her tokens, so re-read whenever she comes back to the house.
  useEffect(() => {
    const refresh = () => { if (document.visibilityState === 'visible') void load(); };
    window.addEventListener('focus', refresh);
    window.addEventListener('pageshow', refresh);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      window.removeEventListener('focus', refresh);
      window.removeEventListener('pageshow', refresh);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [load]);

  const run = useCallback(async (rpc: string, args: Record<string, unknown>, ok?: string): Promise<boolean> => {
    setBusy(true); setNotice('');
    try {
      const { error } = await supabase().rpc(rpc, args);
      if (error) { setNotice(friendly(error.message)); return false; }
      if (ok) setNotice(ok);
      return true;
    } finally {
      await load();
      setBusy(false);
    }
  }, [load]);

  return {
    data, busy, notice, setNotice, reload: load,
    buy: (key: string, name: string) => run('house_buy', { p_key: key }, name + ' is yours! Find it in your storage.'),
    place: (id: string, room: RoomId, x: number, y: number, rot: Rot) => run('house_place', { p_item: id, p_room: room, p_x: x, p_y: y, p_rot: rot }),
    store: (id: string) => run('house_place', { p_item: id, p_room: null, p_x: null, p_y: null, p_rot: 0 }, 'Put away in storage.'),
    setFinish: (room: RoomId, kind: 'wallpaper' | 'floor' | 'light', key: string | null) => run('house_set_finish', { p_room: room, p_kind: kind, p_key: key }),
    heart: (room: RoomId) => run('house_heart', { p_room: room }, 'Heart sent.'),
  };
}
