'use client';

import { useEffect, useState } from 'react';
import { supabase } from '../../lib/supabase';
import { CompanionHero } from './CompanionHero';

/**
 * Izzy's own pixel sprite as a small portrait (idle animation, still on reduced motion).
 * Replaces the old chibi avatar on her identity section so every profile surface matches.
 */
export function CompanionPortrait({ height = 144 }: { height?: number }) {
  const [worn, setWorn] = useState<string[]>([]);
  useEffect(() => {
    let active = true;
    void supabase().rpc('companion_wardrobe').then(({ data }) => {
      if (!active || !data) return;
      const items = (data as { items?: { id: string; worn?: boolean }[] }).items ?? [];
      setWorn(items.filter((item) => item.worn).map((item) => item.id));
    });
    return () => { active = false; };
  }, []);
  // The sprite draws at 2x (128x192); shrink it crisply to the portrait height.
  const factor = height / 192;
  return (
    <div className="companion-portrait" style={{ width: 128 * factor, height, position: 'relative' }} data-testid="companion-portrait">
      <div style={{ position: 'absolute', left: 0, top: 0, transform: `scale(${factor})`, transformOrigin: 'top left' }}>
        <CompanionHero worn={worn} scale={2} />
      </div>
    </div>
  );
}
