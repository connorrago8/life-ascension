'use client';

import { useEffect, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { shouldGate } from '../lib/appearance';
import { CREATOR_GATE_ENABLED } from '../lib/featureFlags';
import { supabase } from '../lib/supabase';

let cached: { userId: string; completed: boolean } | undefined;

export function clearCreatorGateCache() {
  cached = undefined;
}

export function CreatorGate() {
  const pathname = usePathname() || '/';
  const router = useRouter();
  const [banner, setBanner] = useState('');
  useEffect(() => {
    if (!CREATOR_GATE_ENABLED) return;
    let cancelled = false;
    async function run() {
      const { data: auth } = await supabase().auth.getUser();
      if (cancelled || !auth.user) return;
      if (cached?.userId !== auth.user.id) {
        const { data, error } = await supabase().rpc('appearance_get');
        if (cancelled) return;
        if (error || !data) {
          cached = undefined;
          setBanner("We couldn't confirm the change. Check your character before retrying.");
          return;
        }
        cached = { userId: auth.user.id, completed: (data as { completed?: boolean }).completed === true };
        setBanner('');
      }
      if (shouldGate({ completed: cached?.completed ?? null, path: pathname })) router.replace('/create-hero');
    }
    void run();
    return () => { cancelled = true; };
  }, [pathname, router]);
  if (!banner) return null;
  return <p role="status">{banner}</p>;
}
