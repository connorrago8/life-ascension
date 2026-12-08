'use client';

import { useEffect, useState } from 'react';
import '../../app/couple.css';
import { heartProgress } from '../../lib/relationshipHearts';
import { supabase } from '../../lib/supabase';

const SEEN_KEY = 'la.hearts.seen';

export function HeartsMeter({ compact = false }: { compact?: boolean }) {
  const [hearts, setHearts] = useState(0);
  const [rank, setRank] = useState('Cordial');
  const [note, setNote] = useState('');

  useEffect(() => {
    let cancel = false;
    void supabase().rpc('relationship_hearts').then(({ data }) => {
      if (cancel || !data || typeof data !== 'object') return;
      const row = data as { hearts?: number; rank?: string };
      const count = typeof row.hearts === 'number' ? row.hearts : 0;
      const name = typeof row.rank === 'string' ? row.rank : heartProgress(0).rank;
      setHearts(count);
      setRank(name);
      const previous = Number(window.localStorage.getItem(SEEN_KEY));
      if (Number.isFinite(previous) && count > previous) setNote(`Another heart: ${name}.`);
      window.localStorage.setItem(SEEN_KEY, String(count));
    });
    return () => { cancel = true; };
  }, []);

  const progress = heartProgress(hearts);
  return (
    <section className={compact ? 'hearts-compact' : 'couple-card'} aria-label="Shared moments">
      <p className="couple-kicker">Shared moments</p>
      <p>{hearts} hearts</p>
      <p>{rank}</p>
      <div className="hearts-pips" aria-hidden="true">
        {Array.from({ length: 10 }, (_, index) => (
          <span key={index} className={index < hearts ? 'hearts-pip on' : 'hearts-pip'} />
        ))}
      </div>
      <p className="muted">{progress.full ? '10 hearts' : progress.label}</p>
      {!compact && <p>Build hearts by following through on plans you both chose.</p>}
      {note && <p role="status">{note}</p>}
    </section>
  );
}
