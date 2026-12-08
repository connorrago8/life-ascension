'use client';

import { useEffect, useState } from 'react';
import { supabase } from '../../lib/supabase';

type Briefing = { actions: string[]; score: number | null; score_label: string };

/** Owner-only Home briefing. Companion sessions render nothing. No amounts. */
export function FinanceBriefing({ companion }: { companion: boolean }) {
  const [briefing, setBriefing] = useState<Briefing | null>(null);
  useEffect(() => {
    if (companion) return;
    let cancel = false;
    void supabase().rpc('finance_home_briefing').then(({ data }) => {
      if (cancel || !data || typeof data !== 'object') return;
      const row = data as Briefing;
      const actions = Array.isArray(row.actions) ? row.actions.filter((item) => typeof item === 'string').slice(0, 3) : [];
      setBriefing({ actions, score: null, score_label: row.score_label || 'Insufficient data' });
    });
    return () => { cancel = true; };
  }, [companion]);
  if (companion || !briefing || briefing.actions.length === 0) return null;
  return (
    <section className="hub-card" aria-label="Today briefing">
      <p className="eyebrow">Today</p>
      <ol>
        {briefing.actions.map((action) => <li key={action}>{action}</li>)}
      </ol>
      <p className="muted">{briefing.score_label}</p>
      <button type="button" className="btn" onClick={() => { void supabase().rpc('finance_mark_week_reviewed'); }}>Reviewed</button>
    </section>
  );
}
