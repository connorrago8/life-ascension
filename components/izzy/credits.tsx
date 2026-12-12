'use client';

import { useCallback, useEffect, useState } from 'react';
import { CREDIT_TEMPLATES } from '../../lib/izzyCompanion/config';
import { supabase } from '../../lib/supabase';

type Credit = { id: string; title: string; xp: number; gameDay: string; undone: boolean };
type CreditStatus = { linked: boolean; role?: 'giver' | 'receiver'; xpPerCredit?: number; dailyCap?: number; usedToday?: number; credits: Credit[] };

function useCreditStatus() {
  const [status, setStatus] = useState<CreditStatus | null>(null);
  const load = useCallback(async () => {
    const { data, error } = await supabase().rpc('companion_credit_status');
    setStatus(error || !data ? null : (data as CreditStatus));
  }, []);
  useEffect(() => { void load(); }, [load]);
  return { status, load };
}

/** Connor's side: log something Izzy did. The XP is hers only, with a daily cap. */
export function GiveIzzyCredit({ partnerName = 'Izzy' }: { partnerName?: string }) {
  const { status, load } = useCreditStatus();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  if (!status?.linked || status.role !== 'giver') return null;
  const left = Math.max(0, (status.dailyCap ?? 0) - (status.usedToday ?? 0));
  async function give(title: string) {
    if (!title.trim() || busy) return;
    setBusy(true); setMessage(null);
    const { data, error } = await supabase().rpc('companion_give_credit', { p_request: crypto.randomUUID(), p_title: title.trim() });
    setBusy(false);
    if (error) { setMessage(error.message.includes('limit') ? `That's today's ${status?.dailyCap} credits. More tomorrow.` : "That didn't save. Try again."); return; }
    const xp = (data as { xpAwarded?: number } | null)?.xpAwarded ?? 0;
    setMessage(`+${xp} XP for ${partnerName}: “${title.trim()}”. She'll see you noticed.`);
    setText('');
    await load();
  }
  return (
    <section className="iz-credit hub-card" data-testid="give-credit">
      <button type="button" className="iz-credit-cta" aria-expanded={open} onClick={() => { setOpen(!open); setMessage(null); }}>
        <span aria-hidden="true">✦</span> Give {partnerName} credit
      </button>
      {message && <p className="iz-toast" role="status">{message}</p>}
      {open && (
        <div className="iz-credit-body">
          <p className="iz-muted">Saw her do something? +{status.xpPerCredit} XP to her own total, never yours. {left} of {status.dailyCap} left today.</p>
          <div className="iz-templates" role="group" aria-label="Credit templates">
            {CREDIT_TEMPLATES.map((t) => <button key={t} type="button" className="iz-template" disabled={busy || left === 0} onClick={() => void give(t)}>{t}</button>)}
          </div>
          <form className="iz-row" onSubmit={(e) => { e.preventDefault(); void give(text); }}>
            <input className="iz-input" aria-label="Something else she did" maxLength={80} value={text} onChange={(e) => setText(e.target.value)} placeholder="Something else…" />
            <button className="iz-btn" type="submit" disabled={busy || left === 0 || !text.trim()}>Give</button>
          </form>
        </div>
      )}
    </section>
  );
}

/** Izzy's side: "Connor saw you" notes, each with Undo (removes that credit; never negative XP). */
export function ConnorSawYou({ partnerName = 'Connor', onChanged }: { partnerName?: string; onChanged?: () => void }) {
  const { status, load } = useCreditStatus();
  const [busy, setBusy] = useState<string | null>(null);
  if (!status?.linked || status.role !== 'receiver') return null;
  const live = status.credits.filter((c) => !c.undone);
  if (live.length === 0) return null;
  async function undo(id: string) {
    setBusy(id);
    await supabase().rpc('companion_undo_credit', { p_credit: id });
    setBusy(null);
    await load();
    onChanged?.();
  }
  return (
    <section className="iz-card iz-saw" data-testid="connor-saw-you" aria-labelledby="iz-saw-title">
      <h2 id="iz-saw-title">{partnerName} saw you ♥</h2>
      <ul className="iz-quest-list">
        {live.slice(0, 5).map((c) => (
          <li key={c.id}><span><strong>{c.title}</strong> <span className="iz-chip">+{c.xp} XP</span></span>
            <button type="button" className="iz-link" disabled={busy === c.id} onClick={() => void undo(c.id)}>Undo</button></li>
        ))}
      </ul>
    </section>
  );
}
