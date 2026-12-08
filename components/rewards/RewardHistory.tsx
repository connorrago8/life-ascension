'use client';

import { useEffect, useState } from 'react';
import { supabase } from '../../lib/supabase';
import { RewardPhotoView } from './RewardPhotoView';
import './reward-photo.css';

type Earned = { id: string; questTitle?: string; body: string; status: string; earnedAt?: string | null; hasPhoto?: boolean };

/** Rewards that were opened by finishing a quest, newest first. Photos stay viewable here. */
export function RewardHistory() {
  const [rows, setRows] = useState<Earned[] | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  useEffect(() => {
    void supabase().rpc('companion_my_rewards').then(({ data, error }) => {
      setRows(error || !Array.isArray(data) ? [] : data as Earned[]);
    });
  }, []);
  if (rows === null || rows.length === 0) return null;
  return (
    <section className="panel" aria-label="Rewards you earned">
      <h2>Gifts you earned</h2>
      {rows.map((row) => (
        <article className="rp-gift" key={row.id}>
          <h4>{row.questTitle ? row.questTitle.toUpperCase() : 'FROM IZZY'}</h4>
          {row.body && <p>{row.body}</p>}
          {row.hasPhoto && (open === row.id
            ? <RewardPhotoView rewardId={row.id} alt={`Photo reward for ${row.questTitle ?? 'a quest'}`} />
            : <button className="btn ghost" type="button" onClick={() => setOpen(row.id)}>View photo</button>)}
        </article>
      ))}
    </section>
  );
}
