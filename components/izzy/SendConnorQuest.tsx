'use client';

import { useState } from 'react';
import { SEND_TEMPLATES } from '../../lib/izzyCompanion/config';
import { supabase } from '../../lib/supabase';

/**
 * One-tap "Send Connor a quest". Reuses the existing companion_send_quest RPC, so the quest lands on
 * his board with the standard quest XP, paid only to whoever completes it. No shared XP.
 */
export function SendConnorQuest({ partnerName = 'Connor', onSent }: { partnerName?: string; onSent?: () => void }) {
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [note, setNote] = useState('');
  const [due, setDue] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  function pick(id: string) {
    const t = SEND_TEMPLATES.find((row) => row.id === id);
    if (!t) return;
    setTitle(t.title); setNote(t.note);
  }
  async function send() {
    if (!title.trim()) return;
    setBusy(true); setMessage(null);
    const { error } = await supabase().rpc('companion_send_quest', { p_title: title.trim(), p_description: note.trim(), p_due: due || null, p_reward: '', p_cadence: 'daily' });
    setBusy(false);
    if (error) { setMessage("That didn't send. Nothing changed, try again."); return; }
    setTitle(''); setNote(''); setDue(''); setOpen(false);
    setMessage(`Sent! It's on ${partnerName}'s quest board.`);
    onSent?.();
  }
  return (
    <section className="iz-send" data-testid="send-connor-quest">
      <button type="button" className="iz-send-cta" onClick={() => { setOpen(!open); setMessage(null); }} aria-expanded={open}>
        <span aria-hidden="true">✉</span> Send {partnerName} a quest
      </button>
      {message && <p className="iz-toast" role="status">{message}</p>}
      {open && (
        <form className="iz-card iz-send-sheet" onSubmit={(e) => { e.preventDefault(); void send(); }}>
          <div className="iz-templates" role="group" aria-label="Quick templates">
            {SEND_TEMPLATES.map((t) => (
              <button key={t.id} type="button" className="iz-template" aria-pressed={title === t.title} onClick={() => pick(t.id)}>
                <span aria-hidden="true">{t.glyph}</span>{t.label}
              </button>
            ))}
          </div>
          <label htmlFor="iz-send-title">Quest</label>
          <input id="iz-send-title" className="iz-input" maxLength={120} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Take me to brunch Sunday" />
          <label htmlFor="iz-send-note">Note (optional)</label>
          <input id="iz-send-note" className="iz-input" maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Anything he should know" />
          <label htmlFor="iz-send-due">Due date (optional)</label>
          <input id="iz-send-due" className="iz-input" type="date" value={due} onChange={(e) => setDue(e.target.value)} />
          <p className="iz-fine">Standard quest XP, and it goes only to {partnerName} when he completes it.</p>
          <button className="iz-btn iz-btn-wide" type="submit" disabled={busy || !title.trim()}>{busy ? 'Sending…' : 'Send quest'}</button>
        </form>
      )}
    </section>
  );
}
