'use client';

import { useCallback, useEffect, useState } from 'react';
import { supabase } from '../../lib/supabase';

type DayRow = { day: string; status: string; xp?: number };
type BillRow = { due_on: string; status: string; xp?: number };
type Evaluation = {
  xp_awarded: number;
  quiet_days: DayRow[];
  payment_guardian: BillRow[];
  upcoming_bills: number;
  subscription_hunter: { reviewed_this_month: number; rewarded: boolean };
};
type Sub = { merchant_key: string; label: string; charges: number; last_on: string; decision: string | null };

const DAY_LABEL: Record<string, string> = {
  matched: 'Quiet', not_matched: 'Spent', pending_verification: 'Pending', data_missing: 'No data', paused: 'Paused', shadow: 'Not on yet',
};
const shortDay = (d: string) => new Date(d + 'T12:00:00Z').toLocaleDateString('en-US', { weekday: 'short', month: 'numeric', day: 'numeric', timeZone: 'UTC' });

/** Treasury money quests. Auto-tracked from synced Monarch data; XP rules live in SQL. Owner only. */
export function MoneyQuests() {
  const [evalData, setEval] = useState<Evaluation | null>(null);
  const [subs, setSubs] = useState<Sub[]>([]);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const [ev, sb] = await Promise.all([
      supabase().rpc('finance_money_quests_evaluate'),
      supabase().rpc('finance_detected_subscriptions'),
    ]);
    if (ev.error || !ev.data) { setMessage('Money quests could not load.'); return; }
    const data = ev.data as Evaluation;
    setEval(data);
    if (data.xp_awarded > 0) setMessage('Money quests earned +' + data.xp_awarded + ' XP.');
    setSubs(Array.isArray(sb.data) ? sb.data as Sub[] : []);
  }, []);

  useEffect(() => { void load(); }, [load]);

  const review = async (key: string, decision: 'keep' | 'cancel' | 'investigate') => {
    setBusy(true);
    const { data, error } = await supabase().rpc('finance_subscription_review', { p_merchant_key: key, p_decision: decision });
    setBusy(false);
    if (error) { setMessage('Could not save that review.'); return; }
    const xp = (data as { xp_awarded?: number } | null)?.xp_awarded ?? 0;
    setMessage(xp > 0 ? 'Subscription Hunter complete. +' + xp + ' XP.' : 'Review saved.');
    await load();
  };

  const quietWon = evalData?.quiet_days.filter((d) => d.status === 'matched').length ?? 0;
  return (
    <section className="panel" aria-label="Money quests" data-testid="money-quests">
      <p className="eyebrow">TREASURY</p>
      <h2>Money quests</h2>
      <p className="muted">Auto-tracked from Monarch. Each day, bill and month pays once. Nothing is ever taken away.</p>
      {!evalData && !message && <p className="muted">Loading…</p>}
      {evalData && (
        <>
          <h3>Quiet Days</h3>
          <p className="muted">A finished game day with no discretionary spending. <span data-testid="quiet-count">{quietWon}</span> of the last {evalData.quiet_days.length} days.</p>
          <ul className="money-days" data-testid="quiet-days">
            {evalData.quiet_days.map((d) => (
              <li key={d.day} data-status={d.status}>{shortDay(d.day)} · {DAY_LABEL[d.status] ?? d.status}{d.xp ? ' · +' + d.xp + ' XP' : ''}</li>
            ))}
          </ul>
          <h3>Payment Guardian</h3>
          <p className="muted">Every bill due that day paid on time. {evalData.upcoming_bills} upcoming.</p>
          <ul data-testid="payment-guardian">
            {evalData.payment_guardian.length === 0 && <li className="muted">No bills due recently.</li>}
            {evalData.payment_guardian.map((b) => (
              <li key={b.due_on} data-status={b.status}>Due {shortDay(b.due_on)} · {b.status === 'matched' ? 'Paid on time' : 'Not matched yet'}{b.xp ? ' · +' + b.xp + ' XP' : ''}</li>
            ))}
          </ul>
          <h3>Subscription Hunter</h3>
          <p className="muted">Review one recurring charge this month: Keep, Cancel or Investigate. Cancelling happens in the other app.
            {' '}<span data-testid="sub-status">{evalData.subscription_hunter.rewarded ? 'Done this month.' : 'Not done yet this month.'}</span></p>
          <ul data-testid="subscriptions">
            {subs.length === 0 && <li className="muted">No recurring charges found yet.</li>}
            {subs.map((s) => (
              <li key={s.merchant_key}>
                {s.label} · {s.charges} charges · last {shortDay(s.last_on)}{s.decision ? ' · ' + s.decision : ''}
                <span> <button type="button" disabled={busy} onClick={() => void review(s.merchant_key, 'keep')}>Keep</button>
                {' '}<button type="button" disabled={busy} onClick={() => void review(s.merchant_key, 'cancel')}>Cancel</button>
                {' '}<button type="button" disabled={busy} onClick={() => void review(s.merchant_key, 'investigate')}>Investigate</button></span>
              </li>
            ))}
          </ul>
        </>
      )}
      {message && <p role="status">{message}</p>}
      <p className="foot"><a href="/settings/connectors">Connected apps</a></p>
    </section>
  );
}
