'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { loadCatState, type CatState } from '../../lib/cat/client';
import { catRevealed, traitsFor } from '../../lib/cat/model';
import { CAT_GAMES } from '../../lib/cat/config';
import { CatSprite } from './CatSprite';

/** Home card for the cat quest. Renders nothing for accounts that can't own the cat. */
export function CatCarrierCard() {
  const [state, setState] = useState<CatState | null>(null);
  useEffect(() => { void loadCatState(false).then((r) => setState(r.state)); }, []);
  if (!state || !state.eligible) return null;
  const cat = state.cat;
  // Surprise: before the reveal level, render nothing at all.
  if (!catRevealed(state.level, state.unlockLevel, Boolean(cat))) return null;
  if (!cat) {
    return (
      <Link href="/cat" className="cat-card cat-home-card" data-testid="cat-home-card">
        <span className="cat-carrier" style={{ fontSize: 44 }} aria-hidden="true">🧳</span>
        <div>
          <p className="cat-title">Quest · The Mystery Carrier</p>
          <strong>A mystery carrier just arrived for you. Open it!</strong>
        </div>
      </Link>
    );
  }
  const left = CAT_GAMES.length - new Set(state.playsToday.map((p) => p.game)).size;
  return (
    <Link href={cat.name ? '/cat' : '/cat'} className="cat-card cat-home-card" data-testid="cat-home-card">
      <CatSprite level={state.level} fur={cat.fur} worn={cat.worn} size={84} sleeping={cat.wasAway} showBowl={false} />
      <div>
        <p className="cat-title">{traitsFor(state.level).title ?? traitsFor(state.level).stage.label}</p>
        <strong>{cat.name ?? 'Name your cat'}</strong>
        <p className="muted">🐟 {cat.treats} · {left > 0 ? left + ' daily game' + (left === 1 ? '' : 's') + ' left' : 'All games done today'}</p>
      </div>
    </Link>
  );
}

/** Small cosmetic companion for crawl screens. Shows only the viewer's own cat when tag-along is on. */
export function CatTagAlong() {
  const [state, setState] = useState<CatState | null>(null);
  useEffect(() => { void loadCatState(false).then((r) => setState(r.state)); }, []);
  if (!state || !state.eligible || !state.cat?.name || !state.cat.tagAlong) return null;
  return (
    <div className="cat-tagalong" data-testid="cat-tagalong">
      <CatSprite level={state.level} fur={state.cat.fur} worn={state.cat.worn} size={56} showBowl={false} />
      <span>{state.cat.name} is tagging along.</span>
    </div>
  );
}
