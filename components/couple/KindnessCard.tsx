'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { DEFAULT_KIND_ACTS, KIND_ACTS, type KindAct, type KindnessState } from '../../lib/kindness';
import { supabase } from '../../lib/supabase';
import '../../app/couple.css';

export function KindnessCard({ partnerName }: { partnerName: string }) {
  const [state, setState] = useState<KindnessState | null>(null);
  const [chosen, setChosen] = useState<KindAct[]>(DEFAULT_KIND_ACTS);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [editing, setEditing] = useState(false);

  const refresh = useCallback(async () => {
    const { data, error } = await supabase().rpc('kindness_state');
    if (error) { setMessage('Kind acts could not load. Try again.'); return; }
    setState(data as KindnessState);
    setChosen(data?.agreement?.acts ?? DEFAULT_KIND_ACTS);
  }, []);
  useEffect(() => { void refresh(); }, [refresh]);

  async function action(rpc: string, args: Record<string, unknown>, success: string) {
    setBusy(true); setMessage('');
    try {
      const { error } = await supabase().rpc(rpc, args);
      if (error) { setMessage('That change could not be saved. Try again.'); return; }
      setEditing(false); setMessage(success); await refresh();
    } finally { setBusy(false); }
  }

  const agreement = state?.agreement;
  const outstanding = state?.ious.filter(i => !i.redeemed) ?? [];
  const redeemed = state?.ious.filter(i => i.redeemed) ?? [];

  return (
    <section className="couple-card" aria-label="Kind acts">
      <h2>Kind acts</h2>
      <p className="muted">Small ways to show up for each other. Both of you choose the acts; either of you can pause new ones.</p>
      {!state && <button className="btn ghost" type="button" onClick={() => void refresh()}>Refresh</button>}
      {outstanding.map(iou => (
        <article className="companion-quest" key={iou.id}>
          <strong>{state?.canRedeem ? `${partnerName} ${KIND_ACTS[iou.act].receipt}` : `A kind act for ${partnerName}: ${KIND_ACTS[iou.act].label}`}</strong>
          {state?.canRedeem && <button className="btn" type="button" disabled={busy}
            onClick={() => void action('kindness_redeem', { p_id: iou.id }, 'Marked done.')}>Mark done</button>}
        </article>
      ))}
      {state && !outstanding.length && <p className="muted">No open kind acts. Nothing to catch up on here.</p>}
      {state && (!agreement || editing || agreement.paused) && (
        <details open={editing || undefined} className="together-disclosure">
          <summary>Choose kind acts together</summary>
          {(Object.keys(KIND_ACTS) as KindAct[]).map(key => (
            <label key={key} style={{ display: 'flex', gap: 10, alignItems: 'center', minHeight: 44 }}>
              <input type="checkbox" checked={chosen.includes(key)} disabled={busy}
                onChange={() => setChosen(current => current.includes(key) ? current.filter(x => x !== key) : [...current, key])} />
              {KIND_ACTS[key].label}
            </label>
          ))}
          <button className="btn" type="button" disabled={busy || chosen.length === 0}
            onClick={() => void action('kindness_propose', { p_acts: chosen }, 'Sent for agreement.')}>Propose acts</button>
          {editing && <button className="btn ghost" type="button" onClick={() => setEditing(false)}>Cancel</button>}
        </details>
      )}
      {agreement && !editing && !agreement.paused && (
        <details className="together-disclosure">
          <summary>{agreement.accepted ? 'Agreed kind acts' : agreement.proposedByMe ? 'Waiting for agreement' : 'Review proposed acts'}</summary>
          <ul>{agreement.acts.map(act => <li key={act}>{KIND_ACTS[act].label}</li>)}</ul>
          {!agreement.accepted && !agreement.proposedByMe && <div className="couple-actions">
            <button className="btn" type="button" disabled={busy} onClick={() => void action('kindness_respond', { p_revision: agreement.revision, p_accept: true }, 'Agreed.')}>Accept</button>
            <button className="btn ghost" type="button" disabled={busy} onClick={() => void action('kindness_respond', { p_revision: agreement.revision, p_accept: false }, 'No problem. Kind acts are paused.')}>Pass for now</button>
          </div>}
          {agreement.accepted && <button className="btn ghost" type="button" disabled={busy} onClick={() => void action('kindness_pause', {}, 'New kind acts paused.')}>Pause new acts</button>}
          {!agreement.accepted && agreement.proposedByMe && <button className="btn ghost" type="button" disabled={busy} onClick={() => void action('kindness_pause', {}, 'Proposal withdrawn.')}>Withdraw proposal</button>}
          <button className="btn ghost" type="button" disabled={busy} onClick={() => setEditing(true)}>Change the list</button>
        </details>
      )}
      {agreement?.paused && <p className="muted">New kind acts are paused.</p>}
      {agreement?.accepted && state?.canRedeem === false && <Link className="btn ghost" href="/more/kindness">My private settings</Link>}
      {redeemed.length > 0 && <details className="together-disclosure"><summary>Done ({redeemed.length})</summary>
        {redeemed.map(iou => <p key={iou.id}>✓ {KIND_ACTS[iou.act].label}</p>)}
      </details>}
      {message && <p className="message" role="status">{message}</p>}
    </section>
  );
}
