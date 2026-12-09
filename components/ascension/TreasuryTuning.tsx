'use client';

import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { TREASURY_RULE_TYPES, type TreasuryQuestDefinition, type TreasuryRuleType } from '../../lib/finance/treasury';
import { gameDayParts } from '../../lib/questStreak';
import { supabase } from '../../lib/supabase';

type ChangeRow = { id: string; quest_key: string; kind: string; created_at: string; old_definition: unknown; new_definition: unknown };
type ResultRow = { quest_key: string; period_start: string; status: string; xp_awarded: number };
type CaseRow = { id: string; quest_key: string; reason_code: string; created_at: string; resolved_at: string | null };
type Preview = { from: string; through: string; totalXp: number; quests: { key: string; name: string; xp: number; status: string }[] };
type TreasurySnapshot = { definitions: TreasuryQuestDefinition[]; changes: ChangeRow[]; results: ResultRow[]; cases: CaseRow[]; monthly_note?: { month_start: string; note: string } | null };

function mapDefinition(row: Record<string, unknown>): TreasuryQuestDefinition {
  return {
    key: String(row.quest_key ?? row.key ?? ''), name: String(row.name ?? ''), description: String(row.description ?? ''),
    active: row.active === true, cadence: row.cadence as TreasuryQuestDefinition['cadence'],
    ruleType: (row.rule_type ?? row.ruleType) as TreasuryQuestDefinition['ruleType'],
    params: row.params && typeof row.params === 'object' && !Array.isArray(row.params) ? row.params as Record<string, unknown> : {},
    xp: Number(row.xp ?? 0), streakBonusXp: Number(row.streak_bonus_xp ?? row.streakBonusXp ?? 0),
    version: Number(row.version ?? 1), paused: row.paused === true,
  };
}

const REASONS = ['wrong_category', 'missing_activity', 'unexpected_result', 'other'] as const;

export function TreasuryTuning() {
  const [snapshot, setSnapshot] = useState<TreasurySnapshot>({ definitions: [], changes: [], results: [], cases: [] });
  const [params, setParams] = useState<Record<string, string>>({});
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [note, setNote] = useState('');
  const [newQuest, setNewQuest] = useState(false);

  const load = useCallback(async () => {
    const { data, error } = await supabase().rpc('finance_treasury_list');
    if (error || !data || typeof data !== 'object') { setMessage('Treasury settings could not load. Nothing was changed.'); return; }
    const value = data as Record<string, unknown>;
    const definitions = Array.isArray(value.definitions) ? value.definitions.map((row) => mapDefinition(row as Record<string, unknown>)) : [];
    const changes = Array.isArray(value.changes) ? value.changes as ChangeRow[] : [];
    const results = Array.isArray(value.results) ? value.results as ResultRow[] : [];
    const cases = Array.isArray(value.cases) ? value.cases as CaseRow[] : [];
    const monthlyNote = value.monthly_note as TreasurySnapshot['monthly_note'];
    setSnapshot({ definitions, changes, results, cases, monthly_note: monthlyNote });
    setParams(Object.fromEntries(definitions.map((row) => [row.key, JSON.stringify(row.params ?? {}, null, 2)])));
    if (monthlyNote?.note) setNote((current) => current || monthlyNote.note);
  }, []);

  useEffect(() => { void load(); }, [load]);

  const latestResults = useMemo(() => {
    const map = new Map<string, ResultRow>();
    for (const row of [...snapshot.results].sort((a, b) => b.period_start.localeCompare(a.period_start))) {
      if (!map.has(row.quest_key)) map.set(row.quest_key, row);
    }
    return map;
  }, [snapshot.results]);

  function patch(key: string, changes: Partial<TreasuryQuestDefinition>) {
    setSnapshot((current) => ({ ...current, definitions: current.definitions.map((row) => row.key === key ? { ...row, ...changes } : row) }));
  }

  async function save(row: TreasuryQuestDefinition) {
    if (busy) return;
    let parsed: Record<string, unknown>;
    try {
      parsed = JSON.parse(params[row.key] ?? '{}') as Record<string, unknown>;
      if (!parsed || Array.isArray(parsed) || typeof parsed !== 'object') throw new Error('object');
    } catch {
      setMessage(`${row.name}: rule settings must be valid JSON.`);
      return;
    }
    setBusy(true); setMessage('');
    try {
      const { error } = await supabase().rpc('finance_treasury_save_definition', {
        p_key: row.key,
        p_request_id: crypto.randomUUID(),
        p_definition: { name: row.name, description: row.description, active: row.active, cadence: row.cadence, params: parsed, xp: row.xp, streak_bonus_xp: row.streakBonusXp, paused: row.paused },
      });
      if (error) { setMessage('That Treasury change could not be saved.'); return; }
      setMessage('Treasury settings saved. Previous settings are in the change log.');
      await load();
    } finally { setBusy(false); }
  }

  async function addQuest(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const form = new FormData(event.currentTarget);
    const key = String(form.get('key') ?? '').trim().toLowerCase().replace(/[^a-z0-9_]+/g, '_');
    const name = String(form.get('name') ?? '').trim();
    const cadence = String(form.get('cadence') ?? 'daily');
    const ruleType = String(form.get('rule_type') ?? 'spend_under') as TreasuryRuleType;
    setBusy(true); setMessage('');
    try {
      const { error } = await supabase().rpc('finance_treasury_create_definition', {
        p_request_id: crypto.randomUUID(),
        p_definition: { quest_key: key, name, description: '', active: true, cadence, rule_type: ruleType, params: {}, xp: 10, streak_bonus_xp: 0 },
      });
      if (error) { setMessage('Quest definition could not be created. Check the name and key.'); return; }
      setNewQuest(false);
      setMessage('Quest added. Configure its private rule settings below.');
      await load();
    } finally { setBusy(false); }
  }

  async function undo(changeId: string) {
    if (busy) return;
    setBusy(true); setMessage('');
    try {
      const { error } = await supabase().rpc('finance_treasury_undo_change', { p_change_id: changeId, p_request_id: crypto.randomUUID() });
      if (error) { setMessage('That change could not be undone.'); return; }
      setMessage('Change undone. XP already earned was left untouched.');
      await load();
    } finally { setBusy(false); }
  }

  async function pause(key: string) {
    if (busy) return;
    setBusy(true); setMessage('');
    try {
      const { error } = await supabase().rpc('finance_treasury_pause_quest', { p_key: key, p_reason: 'unexpected_result', p_request_id: crypto.randomUUID() });
      if (error) { setMessage('That quest could not be paused.'); return; }
      setMessage('Quest paused and logged for review. Earned XP was left untouched.');
      await load();
    } finally { setBusy(false); }
  }

  async function runPreview() {
    if (busy) return;
    setBusy(true); setMessage('');
    try {
      const response = await fetch('/api/finance/treasury/preview', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
      const result = await response.json() as Preview & { error?: string };
      if (!response.ok) { setMessage(result.error ?? 'Preview could not run.'); return; }
      setPreview(result);
    } finally { setBusy(false); }
  }

  async function saveNote() {
    if (busy || !note.trim()) return;
    setBusy(true); setMessage('');
    try {
      const month = `${gameDayParts(new Date()).date.slice(0, 7)}-01`;
      const { error } = await supabase().rpc('finance_treasury_save_monthly_note', { p_month: month, p_note: note.trim() });
      if (error) { setMessage('Monthly check-in could not be saved.'); return; }
      setMessage('Private check-in saved. It does not change quest settings.');
      await load();
    } finally { setBusy(false); }
  }

  return (
    <section className="ascension-track treasury-tuning" aria-label="Treasury tuning">
      <p className="eyebrow">TREASURY</p>
      <h2>Tune your finance quests</h2>
      <p className="muted">Rules run from synced data. No manual completion buttons. Missing coverage earns no XP and shows as Data missing.</p>
      <div className="ascension-row">
        <div><strong>Private last-month preview</strong><p className="muted">Results stay on this page. No amounts, merchants, or balances are sent to the repo.</p></div>
        <button type="button" className="btn" disabled={busy} onClick={() => { void runPreview(); }}>Preview</button>
      </div>
      {preview && <div role="status"><p>{preview.from} through {preview.through}: {preview.totalXp} XP across {preview.quests.length} quests.</p><ul>{preview.quests.map((row) => <li key={row.key}>{row.name}: {row.xp} XP · {row.status.replaceAll('_', ' ')}</li>)}</ul></div>}
      <div className="ascension-row"><div><strong>New quest definition</strong><p className="muted">Pick a rule from the small library; tune the private settings below.</p></div><button type="button" className="btn ghost" disabled={busy} onClick={() => setNewQuest((value) => !value)}>{newQuest ? 'Cancel' : 'Add quest'}</button></div>
      {newQuest && <form className="panel" onSubmit={(event) => { void addQuest(event); }}>
        <label>Key<input className="field" name="key" required maxLength={40} pattern="[a-z][a-z0-9_]{1,39}" placeholder="quiet_week" /></label>
        <label>Name<input className="field" name="name" required maxLength={80} /></label>
        <label>Cadence<select className="field" name="cadence"><option>daily</option><option>weekly</option><option>monthly</option><option>event</option></select></label>
        <label>Rule<select className="field" name="rule_type">{TREASURY_RULE_TYPES.map((item) => <option key={item} value={item}>{item.replaceAll('_', ' ')}</option>)}</select></label>
        <button type="submit" className="btn" disabled={busy}>Create definition</button>
      </form>}
      <ul className="ascension-templates">
        {snapshot.definitions.map((row) => {
          const latest = latestResults.get(row.key);
          return <li key={row.key} className="ascension-row treasury-rule-row" data-quest={row.key}>
            <div className="treasury-rule-fields">
              <div className="ascension-row">
                <div><strong>{row.name}</strong><span className="muted">{row.ruleType.replaceAll('_', ' ')} · {row.cadence}</span></div>
                <label><input type="checkbox" checked={row.active && !row.paused} disabled={busy} onChange={(event) => patch(row.key, { active: event.target.checked, paused: false })} /> On</label>
              </div>
              <p className="muted">{latest ? `${latest.status.replaceAll('_', ' ')} · ${latest.xp_awarded} XP · ${latest.period_start}` : 'Data missing · waiting for a complete sync window'}</p>
              <label>Name<input className="field" value={row.name} maxLength={80} disabled={busy} onChange={(event) => patch(row.key, { name: event.target.value })} /></label>
              <label>Description<input className="field" value={row.description} maxLength={500} disabled={busy} onChange={(event) => patch(row.key, { description: event.target.value })} /></label>
              <div className="ascension-row">
                <label>XP<input className="field" type="number" min={0} max={250} value={row.xp} disabled={busy} onChange={(event) => patch(row.key, { xp: Number(event.target.value) })} /></label>
                <label>Streak bonus<input className="field" type="number" min={0} max={25} value={row.streakBonusXp} disabled={busy} onChange={(event) => patch(row.key, { streakBonusXp: Number(event.target.value) })} /></label>
              </div>
              <label>Private rule settings (JSON)<textarea className="field" rows={4} spellCheck={false} value={params[row.key] ?? JSON.stringify(row.params, null, 2)} disabled={busy} onChange={(event) => setParams((current) => ({ ...current, [row.key]: event.target.value }))} /></label>
              <p className="muted">Account labels and thresholds entered here remain in this owner-only database record.</p>
              <div className="ascension-row">
                <button type="button" className="btn" disabled={busy} onClick={() => { void save(row); }}>Save settings</button>
                <button type="button" className="btn ghost" disabled={busy} onClick={() => { void pause(row.key); }}>This isn’t right · pause</button>
              </div>
            </div>
          </li>;
        })}
      </ul>
      <section aria-label="Monthly Treasury check-in">
        <h3>Monthly check-in</h3>
        <p className="muted">What felt too easy, too hard, or unfair? Your note stays private. It does not change a rule automatically.</p>
        <textarea className="field" rows={3} maxLength={1000} value={note} onChange={(event) => setNote(event.target.value)} />
        <button type="button" className="btn" disabled={busy || !note.trim()} onClick={() => { void saveNote(); }}>Save private note</button>
      </section>
      <section aria-label="Treasury change log">
        <h3>Change log · {snapshot.changes.length}</h3>
        <ul>{snapshot.changes.slice(0, 10).map((change) => <li key={change.id} className="ascension-row">
          <div><strong>{change.quest_key}</strong><span className="muted">{change.kind} · {new Date(change.created_at).toLocaleString()}</span></div>
          <button type="button" className="btn ghost" disabled={busy} onClick={() => { void undo(change.id); }}>Undo</button>
        </li>)}</ul>
      </section>
      {snapshot.cases.length > 0 && <section aria-label="Treasury review cases"><h3>Paused for review</h3><ul>{snapshot.cases.map((item) => <li key={item.id}>{item.quest_key} · {item.reason_code.replaceAll('_', ' ')}</li>)}</ul></section>}
      {message && <p role="status" className="message">{message}</p>}
    </section>
  );
}
