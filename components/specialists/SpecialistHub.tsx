'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { gameDayParts } from '../../lib/questStreak';
import { supabase } from '../../lib/supabase';
import { usePersonalSetup } from '../usePersonalSetup';
import { CLAIM_MESSAGE, classifyQuestJournalClaim, matchJournalActivities, type JournalCandidate } from '../../lib/specialists/journalClaim';
import { memoryTextAllowed, purposeLines, stageLabel, type QuestPurposeRow } from '../../lib/specialists/purpose';

type Auth = { specialist_id: string; enabled: boolean; max_active: number };
type Habit = { specialist_id: string; stage: string; suggested_size: string; reminder_level: string };
type Memory = { id: string; specialist_id: string; key: string; kind: string; epistemic_status: string; body: string; status: string; user_edited: boolean };
type Correction = { id: string; instance_id: string; kind: string; signed_delta: number; reason_code: string; created_at: string };

const SPECIALISTS = [
  { id: 'companionship', label: 'Izzy (Companionship)', note: 'Izzy can give you quests with no approval step.' },
  { id: 'health', label: 'Health Director', note: 'Supports your bedtime routine and sustainable health habits.' },
  { id: 'finance', label: 'Finance Director', note: 'Creates the payday money check on scheduled paydays. No amounts.' },
] as const;

const EPISTEMIC: Record<string, string> = {
  verified: 'Verified fact', self_reported: 'You said', interpretation: 'Interpretation (a guess)', unknown: 'Unknown',
};

export function SpecialistHub() {
  const personal = usePersonalSetup();
  // Clean accounts get a plain Companionship specialist and no payday Finance Director.
  const specialists = SPECIALISTS
    .filter((s) => personal !== false || s.id !== 'finance')
    .map((s) => (personal === false && s.id === 'companionship' ? { ...s, label: 'Companionship', note: 'Your partner can give you quests with no approval step.' } : s));
  const [auths, setAuths] = useState<Auth[]>([]);
  const [habits, setHabits] = useState<Habit[]>([]);
  const [quests, setQuests] = useState<(QuestPurposeRow & { title: string; status: string })[]>([]);
  const [memory, setMemory] = useState<Memory[]>([]);
  const [corrections, setCorrections] = useState<Correction[]>([]);
  const [journal, setJournal] = useState<Record<string, string>>({});
  const [dailyJournal, setDailyJournal] = useState('');
  const [matches, setMatches] = useState<JournalCandidate[]>([]);
  const [journalReviewed, setJournalReviewed] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [draft, setDraft] = useState({ specialist: 'companionship', key: '', kind: 'preference', epistemic: 'self_reported', body: '' });
  const requests = useRef(new Map<string, string>());

  function rid(key: string) {
    const existing = requests.current.get(key);
    if (existing) return existing;
    const created = crypto.randomUUID();
    requests.current.set(key, created);
    return created;
  }

  const load = useCallback(async () => {
    const client = supabase();
    const { data: auth } = await client.auth.getUser();
    if (!auth.user) { setMessage('Sign in to see your specialists.'); return; }
    const [a, h, p, m, c] = await Promise.all([
      client.from('specialist_authorizations').select('specialist_id,enabled,max_active'),
      client.from('specialist_habit_state').select('specialist_id,stage,suggested_size,reminder_level'),
      client.from('quest_purpose').select('*').order('created_at', { ascending: false }).limit(30),
      client.from('specialist_memory').select('id,specialist_id,key,kind,epistemic_status,body,status,user_edited').order('updated_at', { ascending: false }),
      client.from('quest_xp_corrections').select('id,instance_id,kind,signed_delta,reason_code,created_at').order('created_at', { ascending: false }).limit(20),
    ]);
    if (a.error || h.error || p.error || m.error || c.error) { setMessage('Specialists could not load. Nothing was changed.'); return; }
    const rows = (p.data ?? []) as QuestPurposeRow[];
    const ids = rows.map((r) => r.instance_id);
    const qids = rows.map((r) => r.quest_id);
    const [inst, qs] = await Promise.all([
      ids.length ? client.from('quest_instances').select('id,status').in('id', ids) : Promise.resolve({ data: [], error: null }),
      qids.length ? client.from('quests').select('id,title').in('id', qids) : Promise.resolve({ data: [], error: null }),
    ]);
    const statusOf = new Map(((inst.data ?? []) as { id: string; status: string }[]).map((r) => [r.id, r.status]));
    const titleOf = new Map(((qs.data ?? []) as { id: string; title: string }[]).map((r) => [r.id, r.title]));
    setAuths((a.data ?? []) as Auth[]);
    setHabits((h.data ?? []) as Habit[]);
    setQuests(rows.map((r) => ({ ...r, title: titleOf.get(r.quest_id) ?? 'Quest', status: statusOf.get(r.instance_id) ?? 'available' })));
    setMemory((m.data ?? []) as Memory[]);
    setCorrections((c.data ?? []) as Correction[]);
  }, []);

  useEffect(() => { void load(); }, [load]);

  async function call(fn: string, args: Record<string, unknown>, done?: (data: Record<string, unknown>) => string) {
    if (busy) return;
    setBusy(true);
    try {
      const { data, error } = await supabase().rpc(fn, args);
      if (error) { setMessage(error.message); return; }
      setMessage(done ? done((data ?? {}) as Record<string, unknown>) : 'Saved.');
      await load();
    } finally { setBusy(false); }
  }

  function toggle(id: string, enabled: boolean) {
    const current = auths.find((x) => x.specialist_id === id);
    void call('set_specialist_authorization', { p_specialist: id, p_enabled: enabled, p_max_active: current?.max_active ?? 3 },
      () => (enabled ? 'Authorized. The specialist can assign quests within its cap.' : 'Paused. No new quests from this specialist.'));
  }

  function submitJournal(instance: string) {
    const text = journal[instance] ?? '';
    const quest = quests.find((q) => q.instance_id === instance);
    const claim = classifyQuestJournalClaim(text, quest?.title ?? '');
    void call('complete_assigned_quest_from_claim', { p_instance: instance, p_claim: claim, p_request_id: rid(`journal:${instance}:${claim}`) },
      (d) => {
        if (d.ok && claim === 'completed') {
          setJournal((j) => ({ ...j, [instance]: '' }));
          return `${CLAIM_MESSAGE.completed} +${Number(d.xp_awarded ?? 0)} XP${d.restored ? ' (restored)' : ''}`;
        }
        return CLAIM_MESSAGE[claim];
      });
  }

  const active = quests.filter((q) => q.state === 'active');
  function reviewDailyJournal() {
    const today = gameDayParts(new Date()).date;
    setMatches(matchJournalActivities(dailyJournal, active.filter(q => q.game_day === today && q.status !== 'completed').map(q => ({ id: q.instance_id, title: q.title }))));
    setJournalReviewed(true);
  }

  async function confirmDailyJournal() {
    if (busy || !matches.length) return;
    setBusy(true);
    const failed: JournalCandidate[] = [];
    let completed = 0;
    try {
      for (const match of matches) {
        try {
          const { data, error } = await supabase().rpc('complete_assigned_quest_from_claim', { p_instance: match.id, p_claim: 'completed', p_request_id: rid(`journal:${match.id}:completed`) });
          if (error || !data?.ok) failed.push(match);
          else completed++;
        } catch { failed.push(match); }
      }
      setMatches(failed);
      setMessage(`Journal: ${completed} quest receipt(s) recorded.${failed.length ? ' Some could not be saved; retry the remaining matches.' : ''}`);
      if (!failed.length) { setDailyJournal(''); setJournalReviewed(false); }
      await load();
    } finally { setBusy(false); }
  }

  const history = quests.filter((q) => q.state !== 'active');

  return (
    <section className="specialist-hub" aria-label="Specialists">
      {message && <p className="notice" role="status">{message}</p>}

      <h2>Your specialists</h2>
      {specialists.map((s) => {
        const a = auths.find((x) => x.specialist_id === s.id);
        const h = habits.find((x) => x.specialist_id === s.id);
        return (
          <div key={s.id} className="card specialist-row">
            <strong>{s.label}</strong>
            <small>{s.note}</small>
            <small>Stage: {stageLabel(h?.stage ?? 'awareness')} · Reminders: {h?.reminder_level ?? 'full'}{h?.suggested_size === 'small' ? ' · Smaller next steps' : ''}</small>
            <div className="row-actions">
              <button type="button" disabled={busy} onClick={() => toggle(s.id, !a?.enabled)}>{a?.enabled ? 'Pause' : 'Authorize'}</button>
              <button type="button" disabled={busy} onClick={() => void call('specialist_evaluate', { p_specialist: s.id },
                (d) => `Evaluation: ${String(d.outcome ?? 'done')}. Stage ${stageLabel(String(d.stage ?? ''))}.`)}>Evaluate</button>
              {s.id === 'finance' && (
                <button type="button" disabled={busy} onClick={() => void call('specialist_generate_payday', {},
                  (d) => (d.created ? 'Payday check added for today.' : `No new quest (${String(d.reason ?? 'none')}).`))}>Check today</button>
              )}
            </div>
          </div>
        );
      })}

      <h2>Life Journal</h2>
      <div className="card">
        <label>Tell me about your day
          <textarea rows={4} maxLength={2000} value={dailyJournal} disabled={busy}
            placeholder="What happened today? Describe completed activities in separate sentences."
            onChange={e => { setDailyJournal(e.target.value); setMatches([]); setJournalReviewed(false); }} />
        </label>
        <small className="muted">Your words stay on this device. Only confirmed quest receipts are saved.</small>
        <div className="row-actions">
          <button type="button" disabled={busy || !dailyJournal.trim()} onClick={reviewDailyJournal}>Review activities</button>
        </div>
        {journalReviewed && <div>
          <p>{matches.length ? 'Here’s what I picked up. Confirm the activities that happened.' : 'No clear matches for today’s assigned quests. Nothing has been completed.'}</p>
          {matches.map(m => <label key={m.id}><input type="checkbox" checked disabled={busy}
            onChange={() => setMatches(list => list.filter(x => x.id !== m.id))} /> {m.title}</label>)}
          {matches.length > 0 && <button type="button" disabled={busy} onClick={() => void confirmDailyJournal()}>Confirm {matches.length} activities</button>}
        </div>}
      </div>

      <h2>Assigned quests</h2>
      {active.length === 0 && <p className="muted">Nothing assigned right now.</p>}
      {active.map((q) => (
        <div key={q.instance_id} className="card quest-purpose">
          <button type="button" className="link" aria-expanded={open === q.instance_id}
            onClick={() => setOpen(open === q.instance_id ? null : q.instance_id)}>
            <strong>{q.title}</strong> <small>{q.game_day}</small>
          </button>
          {open === q.instance_id && (
            <dl>{purposeLines(q).map(([k, v]) => (<div key={k}><dt>{k}</dt><dd>{v}</dd></div>))}</dl>
          )}
          <label>
            Journal
            <input value={journal[q.instance_id] ?? ''} maxLength={300} placeholder="e.g. I did it this afternoon"
              onChange={(e) => setJournal((j) => ({ ...j, [q.instance_id]: e.target.value }))} />
          </label>
          <small className="muted">Your words stay on this device. Only “done / not done” is saved.</small>
          <div className="row-actions">
            <button type="button" disabled={busy || !(journal[q.instance_id] ?? '').trim()} onClick={() => submitJournal(q.instance_id)}>Tell the journal</button>
            <button type="button" disabled={busy} onClick={() => void call('complete_assigned_quest',
              { p_instance: q.instance_id, p_evidence: 'self_reported', p_method: 'manual', p_request_id: rid(`manual:${q.instance_id}`) },
              (d) => (d.ok ? `Completed. +${Number(d.xp_awarded ?? 0)} XP` : String(d.status ?? 'Not completed')))}>Mark complete</button>
            {q.assigner_confirmed_at && (
              <button type="button" disabled={busy} onClick={() => void call('complete_assigned_quest',
                { p_instance: q.instance_id, p_evidence: 'assigner_confirmed', p_method: 'assigner', p_request_id: rid(`confirmed:${q.instance_id}`) },
                (d) => (d.ok ? `Izzy confirmed it. +${Number(d.xp_awarded ?? 0)} XP` : String(d.status ?? '')))}>Complete (Izzy confirmed)</button>
            )}
          </div>
        </div>
      ))}

      <h2>Recent</h2>
      {history.slice(0, 10).map((q) => (
        <div key={q.instance_id} className="card quest-purpose done">
          <strong>{q.title}</strong> <small>{q.state}{q.retired_reason ? ` · ${q.retired_reason.replace(/_/g, ' ')}` : ''}</small>
          {q.state === 'completed' && q.status === 'completed' && (
            <button type="button" disabled={busy} onClick={() => void call('correct_assigned_completion',
              { p_instance: q.instance_id, p_reason: 'marked_in_error', p_request_id: rid(`correct:${q.instance_id}:${q.game_day}`) },
              (d) => String(d.message ?? d.status ?? 'Corrected.'))}>Undo or correct</button>
          )}
        </div>
      ))}

      <h2>Corrections log</h2>
      <p className="muted">Every correction is kept. Other progress is never removed.</p>
      {corrections.length === 0 ? <p className="muted">No corrections.</p> : (
        <ul className="corrections">
          {corrections.map((c) => (
            <li key={c.id}>{new Date(c.created_at).toLocaleString()} · {c.kind} · {c.signed_delta > 0 ? '+' : ''}{c.signed_delta} XP · {c.reason_code.replace(/_/g, ' ')}</li>
          ))}
        </ul>
      )}

      <h2>Specialist memory</h2>
      <p className="muted">Verified facts are kept apart from interpretations. You can edit or retract anything.</p>
      {memory.filter((m) => m.status === 'active').map((m) => (
        <div key={m.id} className="card memory-row">
          <small>{m.specialist_id} · {m.kind} · <em>{EPISTEMIC[m.epistemic_status] ?? m.epistemic_status}</em>{m.user_edited ? ' · edited by you' : ''}</small>
          <p>{m.body}</p>
          <div className="row-actions">
            <button type="button" disabled={busy} onClick={() => setDraft({ specialist: m.specialist_id, key: m.key, kind: m.kind, epistemic: m.epistemic_status === 'verified' ? 'self_reported' : m.epistemic_status, body: m.body })}>Edit</button>
            <button type="button" disabled={busy} onClick={() => void call('specialist_memory_retract', { p_id: m.id }, () => 'Retracted.')}>Retract</button>
          </div>
        </div>
      ))}
      <form className="card memory-form" onSubmit={(e) => {
        e.preventDefault();
        if (!memoryTextAllowed(draft.body)) { setMessage('Keep memory short, with no amounts or long numbers.'); return; }
        const key = (draft.key || draft.body.toLowerCase().replace(/[^a-z]+/g, '_')).replace(/^_+|_+$/g, '').slice(0, 40) || 'note';
        void call('specialist_memory_save', { p_specialist: draft.specialist, p_key: /^[a-z]/.test(key) ? key : `n_${key}`.slice(0, 40), p_kind: draft.kind, p_epistemic: draft.epistemic, p_body: draft.body },
          () => { setDraft({ ...draft, key: '', body: '' }); return 'Memory saved.'; });
      }}>
        <select value={draft.specialist} onChange={(e) => setDraft({ ...draft, specialist: e.target.value })}>
          <option value="companionship">{personal === false ? 'Companionship' : 'Izzy (Companionship)'}</option>{personal !== false && <option value="finance">Finance</option>}<option value="health">Health</option>
        </select>
        <select value={draft.kind} onChange={(e) => setDraft({ ...draft, kind: e.target.value })}>
          {['preference', 'routine', 'strategy', 'habit', 'context'].map((k) => <option key={k} value={k}>{k}</option>)}
        </select>
        <select value={draft.epistemic} onChange={(e) => setDraft({ ...draft, epistemic: e.target.value })}>
          <option value="self_reported">I&apos;m stating this</option><option value="interpretation">A guess</option><option value="unknown">Unsure</option>
        </select>
        <input value={draft.body} maxLength={200} placeholder="e.g. Short evening quests work best" onChange={(e) => setDraft({ ...draft, body: e.target.value })} />
        <button type="submit" disabled={busy}>Save memory</button>
      </form>
    </section>
  );
}
