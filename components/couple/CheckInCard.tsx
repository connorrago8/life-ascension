'use client';

import { useState } from 'react';
import '../../app/couple.css';
import { checkInProblem, FEELING_PROMPT, HELP_PROMPT, shareLabel } from '../../lib/checkIns';
import { supabase } from '../../lib/supabase';

type Entry = { id: string; feeling: string | null; help: string | null; sharedAt: string | null };

export function CheckInCard({ partnerName }: { partnerName: string }) {
  const [open, setOpen] = useState(false);
  const [feeling, setFeeling] = useState('');
  const [help, setHelp] = useState('');
  const [mine, setMine] = useState<Entry[]>([]);
  const [shared, setShared] = useState<Entry[]>([]);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  async function refresh() {
    const [own, theirs] = await Promise.all([
      supabase().rpc('couple_checkins_mine'),
      supabase().rpc('couple_checkins_shared'),
    ]);
    setMine(Array.isArray(own.data) ? own.data as Entry[] : []);
    setShared(Array.isArray(theirs.data) ? theirs.data as Entry[] : []);
  }

  async function save(share: boolean) {
    const problem = checkInProblem(feeling, help);
    if (problem) {
      setMessage(problem);
      return;
    }
    setBusy(true);
    const { error } = await supabase().rpc('couple_checkin_save', {
      p_feeling: feeling,
      p_help: help,
      p_share: share,
    });
    setBusy(false);
    if (error) {
      setMessage(error.message);
      return;
    }
    setFeeling('');
    setHelp('');
    setMessage(share ? `Share with ${partnerName}` : 'Save privately');
    await refresh();
  }

  async function setSharing(id: string, share: boolean) {
    setBusy(true);
    const { error } = await supabase().rpc('couple_checkin_share', { p_id: id, p_share: share });
    setBusy(false);
    if (error) setMessage(error.message);
    await refresh();
  }

  async function remove(id: string) {
    setBusy(true);
    const { error } = await supabase().rpc('couple_checkin_delete', { p_id: id });
    setBusy(false);
    if (error) setMessage(error.message);
    await refresh();
  }

  if (!open) {
    return (
      <section className="couple-card" aria-label="Check in">
        <button className="btn ghost" type="button" onClick={() => { setOpen(true); void refresh(); }}>Check in</button>
      </section>
    );
  }

  return (
    <section className="couple-card" aria-label="Check in">
      <h2>Check in</h2>
      <label htmlFor="checkin-feeling">{FEELING_PROMPT}</label>
      <textarea id="checkin-feeling" className="field" maxLength={500} value={feeling} onChange={(event) => setFeeling(event.target.value)} />
      <label htmlFor="checkin-help">{HELP_PROMPT}</label>
      <textarea id="checkin-help" className="field" maxLength={500} value={help} onChange={(event) => setHelp(event.target.value)} />
      <div className="couple-actions">
        <button className="btn" type="button" disabled={busy} onClick={() => void save(false)}>Save privately</button>
        <button className="btn ghost" type="button" disabled={busy} onClick={() => void save(true)}>{`Share with ${partnerName}`}</button>
        <button className="btn ghost" type="button" onClick={() => { setOpen(false); setMessage(''); }}>Skip</button>
      </div>
      {mine.length > 0 && (
        <div aria-label="Your check-ins">
          <h2>Your check-ins</h2>
          {mine.map((entry) => (
            <article key={entry.id}>
              {entry.feeling && <p>{entry.feeling}</p>}
              {entry.help && <p>{entry.help}</p>}
              <button className="btn ghost" type="button" disabled={busy} onClick={() => void setSharing(entry.id, !entry.sharedAt)}>
                {shareLabel(partnerName, Boolean(entry.sharedAt))}
              </button>
              <button className="btn ghost" type="button" disabled={busy} onClick={() => void remove(entry.id)}>Delete</button>
            </article>
          ))}
        </div>
      )}
      {shared.length > 0 && (
        <div aria-label="Shared with you">
          <h2>Shared with you</h2>
          {shared.map((entry) => (
            <article key={entry.id}>
              {entry.feeling && <p>{entry.feeling}</p>}
              {entry.help && <p>{entry.help}</p>}
            </article>
          ))}
        </div>
      )}
      {message && <p className="message" role="status">{message}</p>}
    </section>
  );
}
