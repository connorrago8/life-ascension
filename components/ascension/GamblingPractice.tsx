'use client';

import { useCallback, useEffect, useState } from 'react';
import { supabase } from '../../lib/supabase';
import { useCompanionRole } from '../useCompanionRole';

const COPY = {
  ready: 'Choose a practice day without sportsbook deposits or gambling purchases.',
  scheduled: 'Your practice is scheduled. Check back after the day ends and transactions post.',
  complete: 'Practice complete.',
  activity_found: 'Activity found. Pick one change that would make your next practice day easier.',
  data_missing: 'Data missing for this day. Sync or import transactions to verify it.',
  pending_verification: 'Pending verification. A transaction is awaiting posting or classification.',
};

type Practice = {
  status: keyof typeof COPY;
  statement_day?: string;
  can_schedule: boolean;
  xp_awarded?: number;
};

export function GamblingPractice() {
  const role = useCompanionRole();
  const [practice, setPractice] = useState<Practice | null>(null);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  const check = useCallback(async (schedule = false) => {
    setBusy(true);
    setMessage('');
    try {
      const { data, error } = await supabase().rpc('finance_gambling_practice_check', { p_schedule: schedule });
      if (error) setMessage('Could not check practice. Try again.');
      else setPractice(data as Practice);
    } catch {
      setMessage('Could not check practice. Try again.');
    } finally {
      setBusy(false);
    }
  }, []);

  useEffect(() => {
    if (role.status !== 'ready' || role.mode !== 'adventurer') return;
    const refresh = () => { void check(); };
    refresh();
    window.addEventListener('finance-verified', refresh);
    return () => window.removeEventListener('finance-verified', refresh);
  }, [check, role.mode, role.status]);

  if (role.status !== 'ready' || role.mode !== 'adventurer') return null;

  return (
    <section className="ascension-track" aria-label="Gambling-free practice">
      <h2>Gambling-free practice</h2>
      {practice?.statement_day && <p>Practice day <time dateTime={practice.statement_day}>{practice.statement_day}</time></p>}
      <p role="status">{message || (practice && COPY[practice.status]) || 'Checking practice…'}
        {!!practice?.xp_awarded && ` +${practice.xp_awarded} XP`}</p>
      {practice?.status === 'activity_found' && (
        <details>
          <summary>Recovery review</summary>
          <p>What prompted the deposit or purchase? What could you change before your next practice day?</p>
        </details>
      )}
      {practice?.can_schedule && (
        <button className="btn" type="button" disabled={busy} onClick={() => void check(true)}>
          Schedule tomorrow
        </button>
      )}
      {practice?.status !== 'ready' && (
        <button className="btn ghost" type="button" disabled={busy} onClick={() => void check()}>
          Check transactions
        </button>
      )}
    </section>
  );
}
