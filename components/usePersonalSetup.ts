'use client';

import { useEffect, useState } from 'react';
import { personalSetupFrom, type PersonalSetup } from '../lib/personalSetup';
import { supabase } from '../lib/supabase';

const KEY = 'la-personal-setup-v1';

function readCache(): { userId: string; personal: boolean } | null {
  try {
    const raw = window.sessionStorage.getItem(KEY);
    const parsed = raw ? JSON.parse(raw) : null;
    return parsed && typeof parsed.userId === 'string' && typeof parsed.personal === 'boolean' ? parsed : null;
  } catch { return null; }
}

/** null while loading. True keeps Connor's personal setup; false is a clean account. */
export function usePersonalSetup(): PersonalSetup {
  const [personal, setPersonal] = useState<PersonalSetup>(() => (typeof window === 'undefined' ? null : readCache()?.personal ?? null));
  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const client = supabase();
        const { data: auth } = await client.auth.getUser();
        const userId = auth.user?.id;
        if (!userId) { if (active) setPersonal(null); return; }
        const cached = readCache();
        if (cached?.userId === userId && active) setPersonal(cached.personal);
        const result = await client.from('account_setup').select('personal_setup').eq('owner_id', userId).maybeSingle();
        const next = personalSetupFrom(result as { data: { personal_setup?: boolean } | null; error: unknown });
        try { window.sessionStorage.setItem(KEY, JSON.stringify({ userId, personal: next })); } catch { /* private mode */ }
        if (active) setPersonal(next);
      } catch {
        if (active) setPersonal(true);
      }
    })();
    return () => { active = false; };
  }, []);
  return personal;
}
