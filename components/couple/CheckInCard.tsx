'use client';

import { useCallback, useEffect, useState } from 'react';
import '../../app/couple.css';
import { CHECK_IN_PROMPTS, checkInProblem, emptyResponses, promptLabel, shareLabel, type CheckInField } from '../../lib/checkIns';
import { supabase } from '../../lib/supabase';

type Entry = { id: string; weekly: boolean; createdAt?: string; sharedFields?: CheckInField[] } & Record<CheckInField, string | null>;

export function CheckInCard({ partnerName, connected }: { partnerName: string; connected: boolean }) {
  const [open, setOpen] = useState(false);
  const [answers, setAnswers] = useState(emptyResponses);
  const [mine, setMine] = useState<Entry[]>([]);
  const [shared, setShared] = useState<Entry[]>([]);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    const [own, theirs] = await Promise.all([
      supabase().rpc('my_checkins'),
      supabase().rpc('my_checkins_shared'),
    ]);
    if (own.error || theirs.error) {
      setMessage('Could not load your check-ins. Please try again.');
      return;
    }
    setMine(Array.isArray(own.data) ? own.data as Entry[] : []);
    setShared(Array.isArray(theirs.data) ? theirs.data as Entry[] : []);
  }, []);

  useEffect(() => {
    void refresh().finally(() => setLoading(false));
  }, [refresh]);

  async function save() {
    const problem = checkInProblem(...Object.values(answers));
    if (problem) { setMessage(problem); return; }
    setBusy(true);
    setMessage('');
    try {
      const { error } = await supabase().rpc('my_checkin_save', {
        p_feeling: answers.feeling, p_heavy: answers.heavy, p_help: answers.help, p_appreciation: answers.appreciation,
      });
      if (error) { setMessage('Could not save your check-in. Your draft is unchanged.'); return; }
      setAnswers(emptyResponses());
      setOpen(false);
      setMessage('Saved privately.');
      await refresh();
    } finally { setBusy(false); }
  }

  async function setSharing(id: string, field: CheckInField, share: boolean) {
    setBusy(true);
    setMessage('');
    try {
      const { error } = await supabase().rpc('my_checkin_set_share', { p_id: id, p_field: field, p_share: share });
      if (error) { setMessage('Could not change sharing. Please try again.'); return; }
      setMessage(share ? 'Selected answer shared.' : 'Sharing stopped. Your original is still private.');
      await refresh();
    } finally { setBusy(false); }
  }

  return (
    <>
      <section className="couple-card" aria-label="Private check-in">
        <h2>Take a moment for yourself</h2>
        <p className="muted">A private space to think. Nothing is shared unless you choose.</p>
        {!open ? <button className="btn" type="button" onClick={() => setOpen(true)}>Write a check-in</button> : (
          <form onSubmit={event => { event.preventDefault(); void save(); }}>
            {CHECK_IN_PROMPTS.map(({ key, label }) => (
              <div key={key}>
                <label htmlFor={`checkin-${key}`}>{label} (optional)</label>
                <textarea id={`checkin-${key}`} className="field" maxLength={500} rows={2} value={answers[key]}
                  onChange={event => setAnswers(prior => ({ ...prior, [key]: event.target.value }))} />
              </div>
            ))}
            <div className="couple-actions">
              <button className="btn" type="submit" disabled={busy || !Object.values(answers).some(answer => answer.trim())}>Save privately</button>
              <button className="btn ghost" type="button" disabled={busy} onClick={() => { setOpen(false); setMessage(''); }}>Skip for now</button>
            </div>
          </form>
        )}
        {message && <p className="message" role="status">{message}</p>}
        {loading && <p className="muted">Loading your check-ins…</p>}
      </section>
      {mine.length > 0 && (
        <details className="together-disclosure" open={mine.length === 1}>
          <summary>Your check-ins ({mine.length})</summary>
          {mine.map(entry => (
            <article className="couple-card" key={entry.id}>
              {entry.createdAt && <p className="muted">{new Date(entry.createdAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}</p>}
              {CHECK_IN_PROMPTS.filter(({ key }) => entry[key]).map(({ key }) => {
                const isShared = entry.sharedFields?.includes(key) ?? false;
                return (
                  <section key={key}>
                    <h3>{promptLabel(key, entry.weekly)}</h3>
                    <p style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{entry[key]}</p>
                    {(connected || isShared) && (
                      <button className="btn ghost" type="button" disabled={busy}
                        onClick={() => void setSharing(entry.id, key, !isShared)}>{shareLabel(partnerName, isShared)}</button>
                    )}
                    <p className="muted">{isShared ? 'Sharing enabled for this answer' : 'Only you'}</p>
                  </section>
                );
              })}
            </article>
          ))}
        </details>
      )}
      {shared.length > 0 && (
        <details className="together-disclosure">
          <summary>Shared with you ({shared.length})</summary>
          {shared.map(entry => (
            <article className="couple-card" key={entry.id}>
              {CHECK_IN_PROMPTS.filter(({ key }) => entry[key]).map(({ key }) => (
                <section key={key}><h3>{promptLabel(key, entry.weekly)}</h3><p style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{entry[key]}</p></section>
              ))}
            </article>
          ))}
        </details>
      )}
    </>
  );
}
