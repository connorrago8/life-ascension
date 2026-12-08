'use client';

import { useCallback, useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import { CosmeticLevelUp } from './CosmeticLevelUp';
import { CompanionHero } from './companion/CompanionHero';
import { useCompanionRole } from './useCompanionRole';
import { izzyRevealQueue, markSeenAfter } from '../lib/levelUpReveal';
import { PROGRESS_EVENT } from '../lib/progressEvents';
import { supabase } from '../lib/supabase';
import { TUTORIAL_EVENT, tutorialOpen } from '../lib/overlayGate';

type FreshPiece = { id: string; label: string; unlockLevel: number; replaces?: string | null };

/** One reveal mount. Izzy's queue is the fresh server wardrobe. Seen is marked after the last sheet. */
export function LevelUpReveal() {
  const role = useCompanionRole();
  const pathname = usePathname() || '/';
  const [queue, setQueue] = useState<FreshPiece[]>([]);
  const [index, setIndex] = useState(0);
  const [worn, setWorn] = useState<string[]>([]);
  const [open, setOpen] = useState(false);
  const [tutorial, setTutorial] = useState(false);

  const load = useCallback(async () => {
    if (role.mode !== 'companion' || open || tutorialOpen()) return;
    const { data, error } = await supabase().rpc('companion_wardrobe');
    if (error || !data || typeof data !== 'object') return;
    const items = ((data as { items?: { id: string; label: string; unlockLevel: number; fresh?: boolean; worn?: boolean; conflicts?: string[]; replaces?: string | null }[] }).items ?? []);
    const fresh = izzyRevealQueue(items.map((item) => ({
      id: item.id,
      unlockLevel: item.unlockLevel,
      fresh: item.fresh === true,
    }))).map((id) => items.find((item) => item.id === id)).filter((item): item is NonNullable<typeof item> => Boolean(item)).map((item) => ({
      id: item.id,
      label: item.label,
      unlockLevel: item.unlockLevel,
      replaces: item.replaces ? items.find((row) => row.id === item.replaces)?.label ?? item.replaces : null,
    }));
    setWorn(items.filter((item) => item.worn).map((item) => item.id));
    setQueue(fresh);
    setIndex(0);
    setOpen(fresh.length > 0);
  }, [open, role.mode]);

  useEffect(() => { void load(); }, [load, pathname]);

  useEffect(() => {
    const onProgress = () => { void load(); };
    window.addEventListener(PROGRESS_EVENT, onProgress);
    window.addEventListener('focus', onProgress);
    document.addEventListener('visibilitychange', onProgress);
    return () => {
      window.removeEventListener(PROGRESS_EVENT, onProgress);
      window.removeEventListener('focus', onProgress);
      document.removeEventListener('visibilitychange', onProgress);
    };
  }, [load]);

  useEffect(() => {
    const onTutorial = () => {
      const active = tutorialOpen();
      setTutorial(active);
      if (!active) void load();
    };
    onTutorial();
    window.addEventListener(TUTORIAL_EVENT, onTutorial);
    return () => window.removeEventListener(TUTORIAL_EVENT, onTutorial);
  }, [load]);

  const item = open && !tutorial ? queue[index] : undefined;
  if (!item) return null;

  async function dismiss() {
    if (markSeenAfter(index, queue.length)) {
      await supabase().rpc('companion_mark_cosmetics_seen');
      setOpen(false);
      setQueue([]);
      return;
    }
    setIndex((current) => current + 1);
  }

  return (
    <CosmeticLevelUp
      who="izzy"
      level={item.unlockLevel}
      item={{ id: item.id, label: item.label }}
      offerWear
      replaces={item.replaces}
      figure={<CompanionHero worn={[...worn.filter((id) => id !== item.id), item.id]} state="levelup" scale={2} />}
      step={{ n: index + 1, of: queue.length }}
      characterHref="/character"
      onClose={() => { void dismiss(); }}
    />
  );
}
