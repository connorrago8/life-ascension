'use client';

import { useEffect, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { shouldGate } from '../lib/appearance';
import { CREATOR_GATE_ENABLED } from '../lib/featureFlags';
import { supabase } from '../lib/supabase';

let cached: boolean | null | undefined;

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
      if (cached === undefined) {
        const { data, error } = await supabase().rpc('appearance_get');
        if (cancelled) return;
        if (error || !data) {
          cached = null;
          setBanner("We couldn't confirm the change. Check your character before retrying.");
          return;
        }
        cached = (data as { completed?: boolean }).completed === true;
      }
      if (shouldGate({ completed: cached ?? null, path: pathname })) router.replace('/create-hero');
    }
    void run();
    return () => { cancelled = true; };
  }, [pathname, router]);
  if (!banner) return null;
  return <p role="status">{banner}</p>;
}
