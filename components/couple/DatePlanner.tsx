'use client';

import { useState } from 'react';
import '../../app/couple.css';
import { DATE_DURATION_LABEL, DATE_NIGHT_IDEAS, DATE_SETTING_LABEL, type DateCost, type DateDuration, type DateSetting } from '../../lib/dateNightIdeas';
import { datePlanError, filterIdeas, type DateFilters } from '../../lib/dateNightView';
import { parseDateNight, sanitizeDateNight, type DateNightPlan } from '../../lib/dateNightPlan';
import { supabase } from '../../lib/supabase';
import { DateNightOffer } from './DateNightOffer';

const EMPTY: DateFilters = { cost: null, duration: null, setting: null };

export function DatePlanner({
  partnerName,
  preview = false,
  onChanged,
  compact = false,
}: {
  partnerName: string;
  preview?: boolean;
  onChanged?: () => void;
  compact?: boolean;
}) {
  const [note, setNote] = useState('dinner and a movie Friday at 7');
  const [plan, setPlan] = useState<DateNightPlan | null>(null);
  const [filters, setFilters] = useState<DateFilters>(EMPTY);
  const [limit, setLimit] = useState(6);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const ideas = filterIdeas(DATE_NIGHT_IDEAS, filters).slice(0, limit);

  function toggle<K extends keyof DateFilters>(key: K, value: DateFilters[K]) {
    setLimit(6);
    setFilters((current) => ({ ...current, [key]: current[key] === value ? null : value }));
  }

  async function draft(event: React.FormEvent) {
    event.preventDefault();
    let next = parseDateNight(note);
    if (!preview) {
      try {
        const response = await fetch('/api/companion/draft', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ text: note }),
        });
        if (response.ok) {
          const payload = await response.json() as { dateNight?: unknown };
          next = sanitizeDateNight(payload.dateNight) ?? next;
        }
      } catch { /* The local parser already filled next. */ }
    }
    setPlan(next);
    if (!next) setMessage('That plan needs a weekday, a time, and 1 to 5 activities.');
  }

  async function choose(id: number) {
    if (preview) return;
    setBusy(true);
    const { error } = await supabase().rpc('couple_choose_date_idea', { p_id: id });
    setBusy(false);
    if (error) {
      setMessage(datePlanError(error.message, partnerName));
      return;
    }
    setMessage(`Sent to ${partnerName}. They can accept, decline, or pick another time. Planning earns no XP.`);
    onChanged?.();
  }

  const catalog = <>
      <h2>Pick a date idea</h2>
      <p className="muted">Cost, length, and whether you stay in. Choosing one does not invent extra steps.</p>
      <div className="couple-actions" role="group" aria-label="Cost">
        {(['$', '$$', '$$$'] as DateCost[]).map((cost) => (
          <button key={cost} className="btn ghost" type="button" aria-pressed={filters.cost === cost} onClick={() => toggle('cost', cost)}>{cost}</button>
        ))}
      </div>
      <div className="couple-actions" role="group" aria-label="Length">
        {(Object.keys(DATE_DURATION_LABEL) as DateDuration[]).map((duration) => (
          <button key={duration} className="btn ghost" type="button" aria-pressed={filters.duration === duration} onClick={() => toggle('duration', duration)}>{DATE_DURATION_LABEL[duration]}</button>
        ))}
      </div>
      <div className="couple-actions" role="group" aria-label="Home or out">
        {(['home', 'out'] as DateSetting[]).map((setting) => (
          <button key={setting} className="btn ghost" type="button" aria-pressed={filters.setting === setting} onClick={() => toggle('setting', setting)}>{DATE_SETTING_LABEL[setting]}</button>
        ))}
      </div>
      <div className="couple-actions" role="group" aria-label="Rainy day">
        <button className="btn ghost" type="button" aria-pressed={filters.rainy === true} onClick={() => { setLimit(6); setFilters((current) => ({ ...current, rainy: !current.rainy })); }}>Rainy day</button>
      </div>
      <ul className="couple-steps">
        {ideas.map((idea) => (
          <li key={idea.id}>
            <strong>{idea.title}</strong>
            {' '}{idea.cost} · {DATE_DURATION_LABEL[idea.duration]} · {DATE_SETTING_LABEL[idea.setting]}
            <div className="muted">{idea.blurb}</div>
            <button className="btn ghost" type="button" disabled={busy || preview} onClick={() => void choose(idea.id)}>Choose</button>
          </li>
        ))}
      </ul>
      {limit < filterIdeas(DATE_NIGHT_IDEAS, filters).length && (
        <button className="btn ghost" type="button" onClick={() => setLimit((count) => count + 6)}>Show 6 more ideas</button>
      )}
  </>;

  return (
    <section className="couple-card" aria-label="Plan a date">
      <h2>Plan a date</h2>
      <form onSubmit={(event) => void draft(event)}>
        <label htmlFor="date-night-note">Say it in one line</label>
        <textarea id="date-night-note" className="field" maxLength={1000} value={note} onChange={(event) => setNote(event.target.value)} />
        <button className="btn" type="submit" disabled={busy || note.trim().length < 1}>Plan it</button>
      </form>
      {plan && <DateNightOffer plan={plan} partnerName={partnerName} onSaved={onChanged} />}
      {compact ? <details className="together-disclosure"><summary>Browse date ideas</summary>{catalog}</details> : catalog}
      {message && <p className="message" role="status">{message}</p>}
    </section>
  );
}
