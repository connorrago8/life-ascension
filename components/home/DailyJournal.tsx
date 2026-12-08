'use client';

import { useRef, useState } from 'react';
import { supabase } from '../../lib/supabase';
import { matchJournalActivities } from '../../lib/specialists/journalClaim';

type Option = { quest_id: string; title: string; due_date: string; cadence: string };
type Suggestion = Option & { checked: boolean };

export function DailyJournal({ name, onComplete, preview = false }: { name: string; onComplete?: () => void; preview?: boolean }) {
  const [entry, setEntry] = useState('');
  const [suggestions, setSuggestions] = useState<Suggestion[]>([]);
  const [reviewed, setReviewed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const account = useRef<string | null>(null);
  const inFlight = useRef(false);

  async function review() {
    if (inFlight.current || !entry.trim()) return;
    inFlight.current = true;
    setBusy(true); setMessage(''); setReviewed(false);
    try {
      if (preview) { setMessage('Sign in to review your real quests.'); return; }
      const client = supabase();
      const { data: auth, error: authError } = await client.auth.getUser();
      if (authError || !auth.user) { setMessage('Sign in to review your quests.'); return; }
      account.current = auth.user.id;
      const { data, error } = await client.rpc('journal_quest_options');
      if (error || !Array.isArray(data)) { setMessage('Your quests could not load. Nothing was changed. Try again.'); return; }
      const rows = data as Option[];
      const matches = new Set(matchJournalActivities(entry, rows.map(q => ({ id: q.quest_id, title: q.title }))).map(q => q.id));
      setSuggestions(rows.filter(q => matches.has(q.quest_id)).map(q => ({ ...q, checked: true })));
      setReviewed(true);
    } catch { setMessage('Could not review your entry. Nothing was changed.'); }
    finally { inFlight.current = false; setBusy(false); }
  }

  async function confirm() {
    if (inFlight.current || !suggestions.some(q => q.checked)) return;
    inFlight.current = true; setBusy(true); setMessage('');
    try {
      const client = supabase();
      const { data: auth, error: authError } = await client.auth.getUser();
      if (authError || auth.user?.id !== account.current) {
        setSuggestions([]); setReviewed(false); setEntry('');
        setMessage('Your account changed. Please review a new entry.'); return;
      }
      let completed = 0, xp = 0;
      const remaining: Suggestion[] = [];
      for (const q of suggestions) {
        if (!q.checked) { remaining.push(q); continue; }
        try {
          const { data, error } = await client.rpc('complete_journal_quest', { p_quest_id: q.quest_id, p_due_date: q.due_date });
          if (error || data?.quest_completion_confirmed !== true) { remaining.push(q); continue; }
          completed++;
          xp += typeof data.xp_awarded === 'number' && data.xp_awarded > 0 ? data.xp_awarded : 0;
        } catch { remaining.push(q); }
      }
      setSuggestions(remaining);
      const failed = remaining.some(q => q.checked);
      setMessage(`${completed} quest${completed === 1 ? '' : 's'} confirmed${xp ? ` · +${xp} XP` : ''}.${failed ? ' Some could not be saved. Retry the remaining tasks.' : ''}`);
      if (completed > 0) onComplete?.();
    } catch { setMessage('Could not confirm your tasks. Try again; only confirmed completions count.'); }
    finally { inFlight.current = false; setBusy(false); }
  }

  return <section className="hub-card daily-journal" aria-label="Daily journal">
    <div className="daily-journal-kicker"><span>✦ DAILY JOURNAL</span><span className="muted">🔒 Private</span></div>
    <h2>How was your day, {name}?</h2>
    <p>Tell me what you got done, what was challenging, or anything worth remembering.</p>
    <label className="daily-journal-input">
      <span className="sr-only">Your journal entry</span>
      <textarea rows={4} maxLength={4000} value={entry} placeholder="Today I…" disabled={busy}
        onChange={e => { setEntry(e.target.value); setReviewed(false); setSuggestions([]); setMessage(''); }} />
    </label>
    <p className="muted daily-journal-note">Your words stay on this device. Only quest completions you confirm are saved.</p>
    <button type="button" className="btn daily-journal-review" disabled={busy || !entry.trim()} onClick={() => void review()}>{busy && !reviewed ? 'Reviewing…' : 'Review my day →'}</button>
    {reviewed && <div className="daily-journal-suggestions">
      {suggestions.length ? <>
        <h3>Complete these tasks?</h3>
        <p className="muted">Based on your entry, these might be done. Uncheck anything that isn’t.</p>
        {suggestions.map(q => <label key={q.quest_id} className="daily-journal-task"><input type="checkbox" checked={q.checked} disabled={busy} onChange={e => setSuggestions(list => list.map(item => item.quest_id === q.quest_id ? { ...item, checked: e.target.checked } : item))} /><span>{q.title}<small className="muted">{q.cadence === 'weekly' ? 'Weekly quest' : 'Quest'}</small></span></label>)}
        <button type="button" className="btn" onClick={() => void confirm()} disabled={busy || !suggestions.some(q => q.checked)}>{busy ? 'Confirming…' : `Complete ${suggestions.filter(q => q.checked).length} ${suggestions.filter(q => q.checked).length === 1 ? 'task' : 'tasks'}`}</button>
      </> : !message && <p>Nothing clearly matched yet. You can add a little more detail or leave it here. No quests were changed.</p>}
    </div>}
    {message && <p role="status" className="message">{message}</p>}
  </section>;
}
