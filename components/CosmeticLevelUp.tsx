'use client';

import Link from 'next/link';
import { useState, type ReactNode } from 'react';
import { levelUpLines, type CosmeticBearer } from '../lib/levelUpCopy';
import { supabase } from '../lib/supabase';

/** Cosmetic level-up. Aged-gold flash, no confetti, and Nothing equips itself. prefers-reduced-motion: reduce skips the transition. */
export function CosmeticLevelUp({
  who,
  level,
  item,
  onClose,
  characterHref,
  figure,
  step,
  offerWear = false,
  replaces,
}: {
  who: CosmeticBearer;
  level: number;
  item: { id: string; label: string } | null;
  onClose: () => void;
  characterHref: string;
  figure?: ReactNode;
  step?: { n: number; of: number };
  offerWear?: boolean;
  replaces?: string | null;
}) {
  const copy = levelUpLines(who, level, item);
  const [note, setNote] = useState('');
  async function wear() {
    const id = item?.id;
    if (!id) return;
    const call = who === 'izzy'
      ? supabase().rpc('companion_wear_cosmetic', { p_id: id, p_wear: true })
      : supabase().rpc('adventurer_set_worn', { p_id: id, p_wear: true });
    const { error } = await call;
    if (error) {
      setNote("Outfit didn't save. Your previous gear is still on.");
      return;
    }
    window.dispatchEvent(new Event('la:wardrobe-changed'));
    onClose();
  }
  return (
    <div className="cosmetic-level-up" role="dialog" aria-modal="true" aria-labelledby="cosmetic-level-heading">
      <button type="button" className="cosmetic-level-scrim" aria-label="Not now" onClick={onClose} />
      <div className="cosmetic-level-card">
        <h2 id="cosmetic-level-heading">{copy.headline}</h2>
        <p>{copy.subhead}</p>
        <p>{copy.body}</p>
        {copy.gear && <p>{copy.gear}</p>}
        {copy.reveal && <p>{copy.reveal}</p>}
        {copy.awaiting && <p>{copy.awaiting}</p>}
        {step && step.of > 1 && <p>{step.n} of {step.of}</p>}
        {replaces && <p>Replaces {replaces}</p>}
        {figure}
        {note && <p role="status">{note}</p>}
        <div className="companion-actions">
          {offerWear ? (
            <>
              <button className="btn" type="button" onClick={() => { void wear(); }}>Wear</button>
              <button className="btn ghost" type="button" onClick={onClose}>Not now</button>
            </>
          ) : (
            <>
              <Link className="btn" href={characterHref} onClick={onClose}>View Character</Link>
              <button className="btn ghost" type="button" onClick={onClose}>Keep Going</button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
