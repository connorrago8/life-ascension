'use client';

import { useEffect, useState } from 'react';
import { supabase } from '../../lib/supabase';

type DueQuest = { issuer: string; dueDay: number; state: string; closed: boolean; autopayDays: Array<number | null> };

export function FinanceDueList() {
  const [rows, setRows] = useState<DueQuest[]>([]);
  const [setup, setSetup] = useState(false);

  useEffect(() => {
    let cancel = false;
    void supabase().rpc('finance_due_board').then(({ data }) => {
      if (cancel || !data || typeof data !== 'object') return;
      const board = data as { f0?: boolean; quests?: DueQuest[] };
      setSetup(board.f0 === true);
      setRows(Array.isArray(board.quests) ? board.quests : []);
    });
    return () => { cancel = true; };
  }, []);

  return (
    <section className="panel" aria-label="Payment due dates">
      <h2>Payment due dates</h2>
      <p className="muted">Only you. Dates stay unknown until you verify them.</p>
      {setup && <p>Confirm the payment due dates for your credit cards.</p>}
      <ul>
        {rows.map((row) => (
          <li key={`${row.issuer}-${row.dueDay}`}>
            {row.issuer}{row.closed ? ' · closed' : ''} · due day {row.dueDay} · {row.state}
            <span className="muted"> · autopay {row.autopayDays.length === 0 ? 'unknown' : row.autopayDays.map((day) => day ?? 'unknown').join(', ')}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
