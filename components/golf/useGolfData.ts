'use client';

import { useCallback, useEffect, useState } from 'react';
import { supabase } from '../../lib/supabase';
import { GOLF_HOLE_COLUMNS, GOLF_ROUND_COLUMNS, joinRounds, type GolfRound } from '../../lib/golf/types';
import { GOLF_XP_DEFAULTS } from '../../lib/golf/config';

export type GolfXp = { round_xp: number; detail_bonus_xp: number; max_paid_rounds_per_day: number };
export type GolfData =
  | { status: 'loading' }
  | { status: 'signed-out' }
  | { status: 'error'; message: string }
  | { status: 'ready'; rounds: GolfRound[]; xp: GolfXp };

/** Your own rounds only. RLS on golf_rounds / golf_holes is the real gate. */
export function useGolfData() {
  const [data, setData] = useState<GolfData>({ status: 'loading' });
  const load = useCallback(async () => {
    try {
      const client = supabase();
      const { data: auth } = await client.auth.getUser();
      if (!auth.user) { setData({ status: 'signed-out' }); return; }
      const [rounds, holes, xp] = await Promise.all([
        client.from('golf_rounds').select(GOLF_ROUND_COLUMNS).order('played_on', { ascending: false, nullsFirst: true }).limit(500),
        client.from('golf_holes').select(GOLF_HOLE_COLUMNS).limit(9000),
        client.rpc('golf_xp_config'),
      ]);
      if (rounds.error || holes.error) { setData({ status: 'error', message: 'Could not load your rounds.' }); return; }
      const cfg = (xp.data ?? null) as Partial<GolfXp> | null;
      setData({ status: 'ready', rounds: joinRounds(rounds.data, holes.data), xp: { ...GOLF_XP_DEFAULTS, ...(cfg ?? {}) } });
    } catch {
      setData({ status: 'error', message: 'Could not load your rounds.' });
    }
  }, []);
  useEffect(() => { void load(); }, [load]);
  return { data, reload: load };
}
