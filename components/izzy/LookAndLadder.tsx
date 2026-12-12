'use client';

import { useEffect, useState } from 'react';
import { GLOWS, SCENES } from '../../lib/izzyCompanion/config';
import { pickLook } from '../../lib/izzyCompanion/ladder';
import { supabase } from '../../lib/supabase';
import { RewardLadder } from './RewardPath';

const KEY = 'la.izzy.look';

/** Character tab: pick an earned backdrop and glow for Home, and see the reward path. */
export function LookAndLadder() {
  const [level, setLevel] = useState<number | null>(null);
  const [saved, setSaved] = useState<{ scene?: string; glow?: string } | null>(null);
  useEffect(() => {
    try { setSaved(JSON.parse(window.localStorage.getItem(KEY) ?? 'null')); } catch { setSaved(null); }
    void supabase().rpc('companion_wardrobe').then(({ data }) => {
      const lv = Number((data as { level?: number } | null)?.level);
      setLevel(Number.isFinite(lv) && lv > 0 ? lv : 1);
    });
  }, []);
  if (level == null) return null;
  const look = pickLook(level, saved);
  function save(next: { scene?: string; glow?: string }) {
    const merged = { ...look, ...next };
    window.localStorage.setItem(KEY, JSON.stringify(merged));
    setSaved(merged);
  }
  return (
    <>
      <section className="iz-card iz-look" data-testid="izzy-look" aria-labelledby="iz-look-title">
        <h2 id="iz-look-title">Home backdrop</h2>
        <div className="iz-swatches" role="group" aria-label="Backdrop">
          {SCENES.filter((s) => level >= s.level).map((s) => (
            <button key={s.id} type="button" className={`iz-swatch iz-scene-${s.id}`} aria-pressed={look.scene === s.id} onClick={() => save({ scene: s.id })}>{s.label}</button>
          ))}
        </div>
        <h3>Glow</h3>
        <div className="iz-swatches" role="group" aria-label="Glow">
          {GLOWS.filter((g) => level >= g.level).map((g) => (
            <button key={g.id} type="button" className={`iz-swatch iz-glowchip-${g.id}`} aria-pressed={look.glow === g.id} onClick={() => save({ glow: g.id })}>{g.label}</button>
          ))}
        </div>
        <p className="iz-fine">More backdrops and glows unlock as you level up.</p>
      </section>
      <RewardLadder level={level} />
    </>
  );
}
