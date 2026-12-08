'use client';

import { useEffect, useState } from 'react';
import { supabase } from '../../lib/supabase';

export type JournalPartner = { bonded: boolean; name: string | null };

/** Whether an active bond exists and the partner's name. Partner quest suggestions stay off unless bonded. */
export function useJournalPartner(enabled: boolean): JournalPartner {
  const [partner, setPartner] = useState<JournalPartner>({ bonded: false, name: null });
  useEffect(() => {
    if (!enabled) return;
    let active = true;
    void (async () => {
      try {
        const { data, error } = await supabase().rpc('companion_state');
        if (!active || error || !data) return;
        const bond = (data as { bond?: { status?: string; role?: string; partnerName?: string | null } | null }).bond;
        // Same fallback as the partner quests page: the partner's display name, else Izzy for Connor and Connor for Izzy.
        setPartner({ bonded: bond?.status === 'active', name: bond?.partnerName || (bond?.role === 'inviter' ? 'Izzy' : 'Connor') });
      } catch { /* stays unbonded */ }
    })();
    return () => { active = false; };
  }, [enabled]);
  return partner;
}
