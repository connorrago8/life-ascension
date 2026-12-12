'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import './plans.css';
import { gameDayParts } from '../../lib/questStreak';
import { addPlans, announcePlansChanged, cancelPlan, markPlan, planDayLabel, timeLabel, type Plan } from '../../lib/plans/api';
import { parsePlanList } from '../../lib/plans/dates';
import { PLAN_CONFIG } from '../../lib/plans/config';
import { usePlans } from './usePlans';
import { useJournalPartner } from '../journal/useJournalPartner';

export type Accent = 'cyan' | 'magenta';

function PlanRow({ plan, today, partnerName, onMark, onCancel, busy }: {
  plan: Plan; today: string; partnerName: string; busy: boolean;
  onMark?: (status: 'done' | 'skipped') => void; onCancel?: () => void;
}) {
  const who = plan.shared ? (plan.mine ? `You + ${partnerName}` : `${partnerName} + you`) : 'Just you';
  return <li className={`pl-row${plan.shared ? ' pl-shared' : ''}`} data-plan={plan.id} data-date={plan.date}>
    <div className="pl-when"><span className="pl-day">{planDayLabel(plan.date, today)}</span>{plan.time && <span className="pl-time">{timeLabel(plan.time)}</span>}</div>
    <div className="pl-what"><strong>{plan.title}</strong><small>{who}</small></div>
    {onMark && <div className="pl-actions">
      <button type="button" className="pl-btn pl-did" disabled={busy} onClick={() => onMark('done')}>Did it · +{PLAN_CONFIG.xpDidIt} XP</button>
      <button type="button" className="pl-btn pl-skip" disabled={busy} onClick={() => onMark('skipped')}>Skipped</button>
    </div>}
    {plan.mark && <span className="pl-chip">{plan.mark === 'done' ? `✓ Did it${plan.xp ? ` · +${plan.xp} XP` : ''}` : 'Skipped'}</span>}
    {onCancel && <button type="button" className="pl-x" aria-label={`Remove ${plan.title}`} disabled={busy} onClick={onCancel}>✕</button>}
  </li>;
}

/** How long the confirmation stays after "Did it" or "Skipped". */
export const PLAN_TOAST_MS = 6000;

/** Top-of-Home reminder: today's plans, and earlier plans still waiting for "Did it" or "Skipped". */
export function PlanReminders({ accent, onXp, preview = false }: { accent: Accent; onXp?: () => void; preview?: boolean }) {
  const { state } = usePlans(!preview);
  const partnerName = useJournalPartner(!preview).name ?? 'your partner';
  const [busy, setBusy] = useState<string | null>(null);
  const [toast, setToast] = useState<{ text: string; id: number } | null>(null);
  /** Plans marked during this visit stay listed with their result, so the card never vanishes under the tap. */
  const [justMarked, setJustMarked] = useState<Record<string, { status: 'done' | 'skipped'; xp: number }>>({});
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);
  if (!state) return null;
  const due = state.plans.filter(p => p.date <= state.today && (!p.mark || justMarked[p.id]));
  if (!due.length && !toast) return null;
  function show(text: string) {
    setToast(prev => ({ text, id: (prev?.id ?? 0) + 1 }));
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setToast(null), PLAN_TOAST_MS);
  }
  async function mark(plan: Plan, status: 'done' | 'skipped') {
    setBusy(plan.id);
    const r = await markPlan(plan.id, status);
    setBusy(null);
    if (!r.ok) { show(r.message.includes('not happened') ? 'You can mark it on the day.' : 'That did not save. Try again.'); return; }
    const xp = Math.max(0, r.data.xpAwarded ?? 0);
    if (r.data.already) show('Already marked.');
    else if (status === 'done') show(xp ? String.fromCharCode(10003) + ' Did it · +' + xp + ' XP. Nice.' : String.fromCharCode(10003) + ' Did it.');
    else show('Marked skipped. No XP lost.');
    setJustMarked(prev => ({ ...prev, [plan.id]: { status: (r.data.status === 'skipped' ? 'skipped' : 'done'), xp } }));
    announcePlansChanged();
    if (status === 'done' && xp) onXp?.();
  }
  return <section className={'pl-card pl-reminder pl-' + accent} aria-label="Today's plans" data-testid="plan-reminders">
    <p className="pl-kicker"><span aria-hidden="true">⏰</span> Today’s plans</p>
    {toast && <p key={toast.id} className="pl-toast pl-toast-pop" role="status" aria-live="polite" data-testid="plan-toast">{toast.text}</p>}
    {due.length > 0 && <ul className="pl-list">
      {due.map(p => {
        const local = justMarked[p.id];
        const plan = local ? { ...p, mark: local.status, xp: local.xp } : p;
        return <PlanRow key={p.id} plan={plan} today={state.today} partnerName={partnerName} busy={busy === p.id}
          onMark={plan.mark ? undefined : s => void mark(p, s)} />;
      })}
    </ul>}
    <p className="pl-note">Tap Did it after it happens. Skipping never costs XP.</p>
  </section>;
}

type Draft = { id: number; title: string; date: string; time: string; shared: boolean };

/** Upcoming plans plus the "Add plans" paste box with an editable preview. */
export function PlansCard({ accent, preview = false }: { accent: Accent; preview?: boolean }) {
  const { state, failed } = usePlans(!preview);
  const partner = useJournalPartner(!preview);
  const partnerName = partner.name ?? 'your partner';
  const bonded = partner.bonded;
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const [drafts, setDrafts] = useState<Draft[] | null>(null);
  const [skipped, setSkipped] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const inFlight = useRef(false);
  const today = state?.today ?? gameDayParts(new Date()).date;
  const upcoming = useMemo(() => (state?.plans ?? []).filter(p => p.date > today), [state, today]);

  function readText() {
    const { plans, skipped } = parsePlanList(text, today);
    setDrafts(plans.map((p, i) => ({ id: i, title: p.title, date: p.date, time: p.time ?? '', shared: bonded && p.shared })));
    setSkipped(skipped); setMessage(plans.length ? '' : 'No dates found. Try "Sat 12/19 Christmas party 7pm".');
  }
  async function save() {
    if (!drafts?.length || inFlight.current) return;
    if (preview) { setMessage('Sign in to save plans.'); return; }
    inFlight.current = true; setBusy(true); setMessage('');
    const r = await addPlans(drafts.filter(d => d.title.trim() && d.date).map(d => ({ title: d.title.trim(), date: d.date, time: d.time || null, shared: bonded && d.shared })));
    inFlight.current = false; setBusy(false);
    if (!r.ok) { setMessage('Those plans were not saved. Your text is still here.'); return; }
    setMessage(`${r.data.added} plan${r.data.added === 1 ? '' : 's'} saved${r.data.already ? ` · ${r.data.already} already there` : ''}.`);
    setDrafts(null); setText(''); setSkipped([]); setOpen(false);
    announcePlansChanged();
  }
  async function remove(plan: Plan) {
    setBusy(true);
    const r = await cancelPlan(plan.id);
    setBusy(false);
    if (!r.ok || !r.data) { setMessage('That plan could not be removed.'); return; }
    announcePlansChanged();
  }
  const edit = (id: number, patch: Partial<Draft>) => setDrafts(list => list?.map(d => d.id === id ? { ...d, ...patch } : d) ?? null);

  return <section className={`pl-card pl-${accent}`} aria-label="Upcoming plans" data-testid="plans-card">
    <div className="pl-head">
      <p className="pl-kicker"><span aria-hidden="true">📅</span> Upcoming</p>
      <button type="button" className="pl-add-toggle" aria-expanded={open} onClick={() => { setOpen(!open); setMessage(''); }}>{open ? 'Close' : '+ Add plans'}</button>
    </div>
    {open && <div className="pl-paste">
      <label className="pl-label" htmlFor="pl-paste-text">Paste your calendar or type plans, one per line</label>
      <textarea id="pl-paste-text" rows={4} maxLength={4000} value={text} disabled={busy} placeholder={'Sat 12/19 Christmas party 7pm\nDec 24 dinner at mom’s\nnext Friday golf 9am'}
        onChange={e => { setText(e.target.value); setDrafts(null); }} />
      <button type="button" className="pl-btn pl-primary" disabled={busy || !text.trim()} onClick={readText}>Read plans</button>
      {drafts && drafts.length > 0 && <div className="pl-preview" aria-label="Check your plans">
        <p className="pl-note">Check these before saving. Nothing is saved yet.</p>
        {drafts.map(d => <fieldset key={d.id} className="pl-draft">
          <legend className="sr-only">Plan {d.id + 1}</legend>
          <input className="pl-input" aria-label="Plan title" maxLength={80} value={d.title} onChange={e => edit(d.id, { title: e.target.value })} />
          <div className="pl-draft-row">
            <input className="pl-input" type="date" aria-label="Plan date" value={d.date} onChange={e => edit(d.id, { date: e.target.value })} />
            <input className="pl-input" type="time" aria-label="Plan time" value={d.time} onChange={e => edit(d.id, { time: e.target.value })} />
          </div>
          <div className="pl-seg" role="group" aria-label="Who is this for">
            <button type="button" aria-pressed={!d.shared} onClick={() => edit(d.id, { shared: false })}>Me</button>
            <button type="button" aria-pressed={d.shared} disabled={!bonded} onClick={() => edit(d.id, { shared: true })}>Both of us</button>
            <button type="button" className="pl-x" aria-label={`Drop ${d.title}`} onClick={() => setDrafts(list => list?.filter(x => x.id !== d.id) ?? null)}>✕</button>
          </div>
        </fieldset>)}
        {skipped.length > 0 && <p className="pl-note">No date found, left out: {skipped.slice(0, 3).join(' · ')}</p>}
        <button type="button" className="pl-btn pl-primary" disabled={busy} onClick={() => void save()}>{busy ? 'Saving…' : `Save ${drafts.length} plan${drafts.length === 1 ? '' : 's'}`}</button>
      </div>}
    </div>}
    {failed && <p className="pl-note">Plans could not load.</p>}
    {!failed && state && !upcoming.length && !open && <p className="pl-note">Nothing planned yet. Add a party, dinner or tee time and it shows up here and as a reminder on the day.</p>}
    {upcoming.length > 0 && <ul className="pl-list">
      {upcoming.slice(0, 12).map(p => <PlanRow key={p.id} plan={p} today={today} partnerName={partnerName} busy={busy} onCancel={p.mine ? () => void remove(p) : undefined} />)}
    </ul>}
    {message && <p className="pl-toast" role="status">{message}</p>}
  </section>;
}
