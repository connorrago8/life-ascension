'use client';

import { useState } from 'react';
import '../../app/couple.css';
import type { DateNightPlan } from '../../lib/dateNightPlan';
import { datePlanError } from '../../lib/dateNightView';
import { dateSlot, draftSlot } from '../../lib/dateNightSchedule';
import { supabase } from '../../lib/supabase';

export function DateNightOffer({ plan, partnerName = 'your partner', onSaved, onCancel, preview = false }: {
  plan: DateNightPlan; partnerName?: string; onSaved?: (id: string) => void; onCancel?: () => void; preview?: boolean;
}) {
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [note, setNote] = useState('');
  const [title, setTitle] = useState(plan.venue ? `${plan.title} @ ${plan.venue}`.slice(0, 120) : plan.title);
  const [activities, setActivities] = useState(plan.steps.join('\n'));
  const [slot, setSlot] = useState(() => draftSlot(plan.due));
  const steps = activities.split('\n').map((step) => step.trim()).filter(Boolean);
  const valid = title.trim().length > 0 && steps.length >= 1 && steps.length <= 5 && steps.every((s) => s.length <= 120)
    && !!slot.date && !!slot.time;

  async function save() {
    if (busy || sent || !valid || preview) return;
    setBusy(true);
    setNote('');
    const [hour, minute] = slot.time.split(':').map(Number);
    const { data, error } = await supabase().rpc('couple_create_date_night_at', {
      p_title: title, p_steps: steps, p_date: slot.date, p_hour: hour, p_minute: minute,
    });
    setBusy(false);
    if (error) {
      setNote(datePlanError(error.message, partnerName));
      return;
    }
    setSent(true);
    setNote(`Sent to ${partnerName}. They can accept, suggest another time, or pass for now.`);
    window.dispatchEvent(new Event('date-plans-changed'));
    if (typeof data === 'string') onSaved?.(data);
  }

  return (
    <section className="couple-card" aria-label="Date night plan">
      <h2>Review your date idea</h2>
      {sent ? <p>{title}</p> : <>
        <label>Title<input className="field" maxLength={120} value={title} onChange={(e) => setTitle(e.target.value)} /></label>
        <label>Activities (one per line, up to 5)<textarea className="field" rows={3} value={activities} onChange={(e) => setActivities(e.target.value)} /></label>
        <div className="couple-actions">
          <label>Date<input className="field" type="date" min={dateSlot(new Date()).date} value={slot.date} onChange={(e) => setSlot(s => ({...s, date:e.target.value}))} /></label>
          <label>Time (CT)<input className="field" type="time" value={slot.time} onChange={(e) => setSlot(s => ({...s, time:e.target.value}))} /></label>
        </div>
        <p className="muted">Just a suggestion, not a booking.</p>
        <div className="couple-actions">
          <button className="btn" type="button" disabled={busy || !valid || preview} onClick={() => void save()}>Send proposal</button>
          {onCancel && <button className="btn ghost" type="button" disabled={busy} onClick={onCancel}>Cancel</button>}
        </div>
      </>}
      {note && <p className="message" role="status">{note}</p>}
    </section>
  );
}
