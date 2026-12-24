'use client';

import { useEffect, useRef, useState } from 'react';
import { JournalFactReview } from './JournalFactReview';
import { supabase } from '../../lib/supabase';
import { matchJournalActivities } from '../../lib/specialists/journalClaim';
import { suggestJournalAssignments } from '../../lib/journal/assign';
import { assign, completeQuest } from '../../lib/journal/api';
import { addGameDays } from '../../lib/journal/recap';
import type { AssignmentSuggestion } from '../../lib/journal/types';
import type { JournalPartner } from './useJournalPartner';

type Option = { quest_id: string; title: string; due_date: string; cadence: string };
type Pick = Option & { checked: boolean };
type Plan = AssignmentSuggestion & { checked: boolean };

/**
 * Review step for one saved entry. Matches quests the entry says are done and quests it says
 * you or your partner should do. Nothing changes until you tap Apply, and each row is idempotent.
 */
export function JournalReview({ entryId, text, today, partner, onApplied, onClose }: {
  entryId: string; text: string; today: string; partner: JournalPartner;
  onApplied: () => void; onClose: () => void;
}) {
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading');
  const [picks, setPicks] = useState<Pick[]>([]);
  const [plans, setPlans] = useState<Plan[]>([]);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const account = useRef<string | null>(null);
  const inFlight = useRef(false);
  const partnerKey = `${partner.bonded}:${partner.name ?? ''}`;

  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const client = supabase();
        const { data: auth, error: authError } = await client.auth.getUser();
        if (authError || !auth.user) { if (active) { setState('error'); setMessage('Sign in to review your quests.'); } return; }
        account.current = auth.user.id;
        const { data, error } = await client.rpc('journal_quest_options');
        if (!active) return;
        if (error || !Array.isArray(data)) { setState('error'); setMessage('Your quests could not load. Nothing was changed. Try again.'); return; }
        const rows = data as Option[];
        const matches = new Set(matchJournalActivities(text, rows.map(q => ({ id: q.quest_id, title: q.title }))).map(q => q.id));
        setPicks(rows.filter(q => matches.has(q.quest_id)).map(q => ({ ...q, checked: true })));
        setPlans(suggestJournalAssignments(text, { partnerName: partner.name, bonded: partner.bonded }).map(s => ({ ...s, checked: false })));
        setState('ready');
      } catch { if (active) { setState('error'); setMessage('Could not review your entry. Nothing was changed.'); } }
    })();
    return () => { active = false; };
    // The review is for one saved entry; partner details can arrive late and refresh the suggestions.
  }, [entryId, text, partnerKey]); // eslint-disable-line react-hooks/exhaustive-deps

  const chosen = picks.filter(p => p.checked).length + plans.filter(p => p.checked && p.title.trim()).length;

  async function apply() {
    if (inFlight.current || !chosen) return;
    inFlight.current = true; setBusy(true); setMessage('');
    try {
      const { data: auth, error: authError } = await supabase().auth.getUser();
      if (authError || auth.user?.id !== account.current) { setPicks([]); setPlans([]); setMessage('Your account changed. Please review again.'); return; }
      let done = 0, xp = 0, made = 0, sent = 0, already = 0, failed = 0;
      const leftPicks: Pick[] = [];
      for (const q of picks) {
        if (!q.checked) { leftPicks.push(q); continue; }
        const result = await completeQuest(entryId, q.quest_id, q.due_date);
        if (!result.ok || result.data?.quest_completion_confirmed !== true) { leftPicks.push(q); failed++; continue; }
        done++;
        xp += typeof result.data.xp_awarded === 'number' && result.data.xp_awarded > 0 ? result.data.xp_awarded : 0;
      }
      const leftPlans: Plan[] = [];
      for (const s of plans) {
        if (!s.checked || !s.title.trim()) { leftPlans.push(s); continue; }
        const result = await assign(entryId, { ...s, title: s.title.trim() }, addGameDays(today, s.dayOffset));
        if (!result.ok) { leftPlans.push(s); failed++; continue; }
        if ((result.data as { idempotent?: boolean }).idempotent) { already++; continue; }
        if (s.kind === 'self') made++; else sent++;
      }
      setPicks(leftPicks); setPlans(leftPlans);
      const bits = [
        done ? `${done} quest${done === 1 ? '' : 's'} completed${xp ? ` · +${xp} XP` : ''}` : '',
        made ? `${made} new quest${made === 1 ? '' : 's'} added` : '',
        sent ? `${sent} sent to ${partner.name ?? 'your partner'}` : '',
        already ? `${already} already added` : '',
      ].filter(Boolean);
      setMessage(`${bits.join(' · ') || 'Nothing changed'}.${failed ? ' Some could not be saved. Retry the unchecked rows.' : ''}`);
      if (done || made || sent) onApplied();
    } catch { setMessage('Could not apply your choices. Only confirmed changes count.'); }
    finally { inFlight.current = false; setBusy(false); }
  }

  if (state === 'loading') return <p className="jd-empty" role="status">Reading your entry…</p>;
  return <div className="jd-review" aria-label="Review this entry">
    <JournalFactReview entryId={entryId} text={text} today={today}/>
    {picks.length > 0 && <fieldset className="jd-group" disabled={busy}>
      <legend>Complete these quests?</legend>
      {picks.map(q => <label key={q.quest_id} className="daily-journal-task"><input type="checkbox" checked={q.checked} onChange={e => setPicks(list => list.map(i => i.quest_id === q.quest_id ? { ...i, checked: e.target.checked } : i))} /><span>{q.title}<small className="muted">{q.cadence === 'weekly' ? 'Weekly quest' : 'Quest'}</small></span></label>)}
    </fieldset>}
    {plans.length > 0 && <fieldset className="jd-group" disabled={busy}>
      <legend>Add these as quests?</legend>
      {plans.map(s => <div key={s.id} className="jd-plan">
        <label className="daily-journal-task"><input type="checkbox" checked={s.checked} aria-label={`${s.kind === 'self' ? 'Add' : 'Send'} ${s.title}`} onChange={e => setPlans(list => list.map(i => i.id === s.id ? { ...i, checked: e.target.checked } : i))} /><span className="jd-plan-meta">{s.kind === 'self' ? `Add for you · ${s.dayOffset ? 'tomorrow' : 'today'}` : `Send to ${partner.name ?? 'your partner'} · ${s.dayOffset ? 'tomorrow' : 'today'}`}</span></label>
        <input className="field jd-plan-title" maxLength={120} aria-label="Quest title" value={s.title} onChange={e => setPlans(list => list.map(i => i.id === s.id ? { ...i, title: e.target.value } : i))} />
      </div>)}
    </fieldset>}
    {!picks.length && !plans.length && !message && <p className="jd-empty">Nothing matched yet. Your entry is saved. No quests were changed.</p>}
    {(picks.length > 0 || plans.length > 0) && <button type="button" className="btn" onClick={() => void apply()} disabled={busy || !chosen}>{busy ? 'Applying…' : `Apply ${chosen} ${chosen === 1 ? 'choice' : 'choices'}`}</button>}
    {message && <p role="status" className="message">{message}</p>}
    <button type="button" className="btn ghost" onClick={onClose} disabled={busy}>Done</button>
  </div>;
}

