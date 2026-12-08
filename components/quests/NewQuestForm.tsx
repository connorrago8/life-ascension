'use client';

import { useRef, useState } from 'react';
import { gameDayParts } from '../../lib/questStreak';
import { useCompanionRole } from '../useCompanionRole';
import { supabase } from '../../lib/supabase';

/** Where a new quest lands on the board. Domains map to the board tracks in lib/ascension/board.ts. */
const TRACKS = [
  ['personal_growth', 'Personal'],
  ['home', 'Home'],
  ['physical_health', 'Health'],
  ['career', 'Work'],
  ['finance', 'Money'],
  ['relationships', 'Relationship'],
] as const;

export const QUEST_CREATED_EVENT = 'quest-created';

/** The board's one way to add your own quest. Uses the same create_scheduled_quest RPC and XP rules as before. */
export function NewQuestForm() {
  const role = useCompanionRole();
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [domain, setDomain] = useState<string>('personal_growth');
  const [cadence, setCadence] = useState<'daily' | 'weekly' | 'once'>('daily');
  const [date, setDate] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const inFlight = useRef(false);
  if (role.status !== 'ready' || role.mode !== 'adventurer') return null;

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    const clean = title.trim();
    if (!clean || inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setMessage('');
    try {
      const { error } = await supabase().rpc('create_scheduled_quest', {
        p_title: clean,
        p_domain: domain,
        p_cadence: cadence,
        p_date: date || gameDayParts(new Date()).date,
        p_quest_type: 'scheduled',
      });
      if (error) { setMessage(error.message); return; }
      setTitle('');
      setDate('');
      setMessage(`Added “${clean}”. Complete it on your board for XP.`);
      window.dispatchEvent(new Event(QUEST_CREATED_EVENT));
    } catch {
      setMessage('Quest not confirmed. Refresh before adding it again.');
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }

  return (
    <section className="new-quest" aria-label="New quest">
      <button type="button" className="btn ghost new-quest-toggle" aria-expanded={open} onClick={() => setOpen((value) => !value)}>
        {open ? 'Close' : '＋ New quest'}
      </button>
      {open && (
        <form className="panel new-quest-form" onSubmit={(event) => void submit(event)}>
          <label htmlFor="new-quest-title">What will you do?</label>
          <input id="new-quest-title" className="field" maxLength={120} required placeholder="Fold and put away laundry" value={title} onChange={(event) => setTitle(event.target.value)} />
          <div className="form-row">
            <label>Track
              <select className="field" value={domain} onChange={(event) => setDomain(event.target.value)}>
                {TRACKS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              </select>
            </label>
            <label>How often
              <select className="field" value={cadence} onChange={(event) => setCadence(event.target.value as 'daily' | 'weekly' | 'once')}>
                <option value="daily">Every day</option>
                <option value="weekly">Once a week</option>
                <option value="once">One time</option>
              </select>
            </label>
          </div>
          <label htmlFor="new-quest-date">Starts (optional)</label>
          <input id="new-quest-date" className="field" type="date" value={date} onChange={(event) => setDate(event.target.value)} />
          <button className="btn" type="submit" disabled={busy || !title.trim()}>{busy ? 'Adding…' : 'Add quest'}</button>
        </form>
      )}
      {message && <p className="message" role="status">{message}</p>}
    </section>
  );
}
