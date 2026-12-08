'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { LIFE_MAP_PROMPTS, lifeMapText, milestoneProgress } from '../../../lib/lifeMap';
import { supabase } from '../../../lib/supabase';
import { visibleLevers } from '../../../lib/personalSetup';
import { usePersonalSetup } from '../../../components/usePersonalSetup';
import { useCompanionRole } from '../../../components/useCompanionRole';

type Milestone = { id: string; title: string; condition: string | null; weight: number; done: boolean; evidence: string[] };
type Fight = {
  id: string; title: string; description: string | null; startsOn: string | null; endsOn: string | null;
  status: string; reflection: string | null; milestones: Milestone[];
};
type Lever = {
  key: string; title: string; description: string; kind: 'auto_credit' | 'finance_verified' | 'quest';
  templateId: string; enabled: boolean; questId: string | null;
};
type Board = {
  antiVision: string | null; vision: string | null; identity: string | null; mission1y: string | null;
  constraints: string[] | null; snapshots: number; cleanStreak: number; moneyMove: boolean; fights: Fight[];
};

const EMPTY = { antiVision: '', vision: '', identity: '', mission1y: '', constraints: '' };
const fieldStyle = { width: '100%', minHeight: 48, marginTop: 6, boxSizing: 'border-box' as const };
const actionStyle = { minHeight: 44, marginTop: 8 };

export default function LifeMapPage() {
  const personal = usePersonalSetup();
  const role = useCompanionRole();
  const [board, setBoard] = useState<Board | null>(null);
  const [levers, setLevers] = useState<Lever[]>([]);
  const [draft, setDraft] = useState(EMPTY);
  const [editing, setEditing] = useState(false);
  const [loading, setLoading] = useState(true);
  const [fightTitle, setFightTitle] = useState('');
  const [stone, setStone] = useState('');
  const [changed, setChanged] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    const client = supabase();
    const [mapResult, leverResult] = await Promise.all([
      client.rpc('life_map_board'),
      client.rpc('life_lever_board'),
    ]);
    if (mapResult.error || !mapResult.data || typeof mapResult.data !== 'object') {
      setMessage(mapResult.error?.message ?? 'Life Map did not load.');
      setLoading(false);
      return;
    }
    setBoard(mapResult.data as Board);
    if (leverResult.error) {
      setMessage(leverResult.error.message);
    } else {
      setLevers(Array.isArray(leverResult.data) ? leverResult.data as Lever[] : []);
    }
    const next = mapResult.data as Board;
    setDraft({
      antiVision: next.antiVision ?? '',
      vision: next.vision ?? '',
      identity: next.identity ?? '',
      mission1y: next.mission1y ?? '',
      constraints: (next.constraints ?? []).join('\n'),
    });
    setLoading(false);
  }, []);

  useEffect(() => { void load(); }, [load]);

  function beginEdit() {
    if (board) {
      setDraft({
        antiVision: board.antiVision ?? '',
        vision: board.vision ?? '',
        identity: board.identity ?? '',
        mission1y: board.mission1y ?? '',
        constraints: (board.constraints ?? []).join('\n'),
      });
    }
    setEditing(true);
  }

  async function save() {
    setBusy(true);
    const { error } = await supabase().rpc('life_map_save', {
      p_anti: draft.antiVision, p_vision: draft.vision, p_identity: draft.identity,
      p_mission: draft.mission1y, p_constraints: draft.constraints.split('\n'),
    });
    setBusy(false);
    setMessage(error ? error.message : 'Life Map saved. No XP awarded.');
    if (!error) {
      setEditing(false);
      await load();
    }
  }

  async function startFight(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    const { error } = await supabase().rpc('life_boss_start', {
      p_title: fightTitle, p_description: null, p_start: null, p_end: null, p_target: null,
    });
    setBusy(false);
    if (!error) setFightTitle('');
    setMessage(error ? error.message : 'Boss fight started.');
    await load();
  }

  async function enableLever(key: string) {
    setBusy(true);
    const { error } = await supabase().rpc('life_lever_enable', { p_key: key, p_title: null });
    setBusy(false);
    setMessage(error ? error.message : 'Quest template added to My Quests.');
    if (!error) await load();
  }

  const active = board?.fights.find((fight) => fight.status === 'active') ?? null;
  const progress = milestoneProgress((active?.milestones ?? []).map((row) => ({ weight: row.weight, done: row.done })));
  const empty = !!board && !board.mission1y && !active;

  if (loading && !board) {
    return <main className="wrap"><p className="eyebrow">LIFE ASCENSION</p><h1>Life Map</h1><p>Loading your private map…</p></main>;
  }

  return (
    <main className="wrap" style={{ maxWidth: 680, overflowX: 'hidden' }}>
      <p className="eyebrow">LIFE ASCENSION</p>
      <h1>Life Map</h1>
      <p className="muted">Only you. <Link href="/more">Back to More</Link></p>

      {empty && (
        <section className="panel" aria-label="Start your Life Map">
          <p>Your map starts with the direction you choose.</p>
          <button className="btn" type="button" style={actionStyle} onClick={beginEdit}>Build my map</button>
        </section>
      )}

      <section className="panel" aria-label="One-year mission">
        <p className="eyebrow">ONLY YOU</p>
        <h2>One-year mission</h2>
        <p>{lifeMapText(board?.mission1y)}</p>
      </section>

      <section className="panel" aria-label="Boss fight">
        <p className="eyebrow">ONLY YOU</p>
        <h2>Monthly boss</h2>
        {active ? (
          <article>
            <h3>{active.title}</h3>
            <p>{progress ? progress.label : 'Not set yet · add milestones'}</p>
            {progress && (
              <div role="progressbar" aria-label="Boss milestone progress" aria-valuemin={0} aria-valuemax={100}
                aria-valuenow={Math.round((progress.done / progress.total) * 100)}
                style={{ height: 8, background: '#23252a', borderRadius: 8, overflow: 'hidden' }}>
                <div style={{ height: 8, width: `${Math.round((progress.done / progress.total) * 100)}%`, background: '#c9a227' }} />
              </div>
            )}
            <ul>
              {(active.milestones ?? []).map((row) => (
                <li key={row.id}>
                  <span>{row.title}{row.done ? ' · done' : ''}</span>
                  <button className="btn ghost" type="button" style={actionStyle} disabled={busy}
                    onClick={() => void supabase().rpc('life_milestone_check', { p_id: row.id, p_done: !row.done }).then(({ error }) => { setMessage(error ? error.message : 'Milestone updated.'); return load(); })}>
                    {row.done ? 'Reopen' : 'Mark complete'}
                  </button>
                  {row.evidence.length > 0 && <p className="muted">Supporting quests: {row.evidence.join(', ')}</p>}
                </li>
              ))}
            </ul>
            <form onSubmit={(event) => {
              event.preventDefault();
              setBusy(true);
              void supabase().rpc('life_milestone_add', { p_fight: active.id, p_title: stone, p_condition: null, p_due: null, p_weight: 1 })
                .then(({ error }) => { setBusy(false); setMessage(error ? error.message : 'Milestone added.'); if (!error) setStone(''); return load(); });
            }}>
              <label>Milestone<input className="field" style={fieldStyle} value={stone} onChange={(event) => setStone(event.target.value)} /></label>
              <button className="btn" type="submit" style={actionStyle} disabled={busy || !stone.trim()}>Add milestone</button>
            </form>
            <label>What changed?<textarea className="field" style={fieldStyle} value={changed} onChange={(event) => setChanged(event.target.value)} /></label>
            <button className="btn" type="button" style={actionStyle} disabled={busy || !changed.trim()}
              onClick={() => void supabase().rpc('life_boss_reflect', { p_id: active.id, p_status: 'won', p_reflection: changed }).then(({ error }) => { setMessage(error ? error.message : 'Boss fight updated.'); return load(); })}>Mark won</button>
          </article>
        ) : (
          <form onSubmit={(event) => void startFight(event)}>
            <p>Not set yet</p>
            <label>Title<input className="field" style={fieldStyle} value={fightTitle} onChange={(event) => setFightTitle(event.target.value)} required /></label>
            <button className="btn" type="submit" style={actionStyle} disabled={busy}>Start boss fight</button>
          </form>
        )}
      </section>

      <section className="panel" aria-label="Daily levers">
        <p className="eyebrow">ONLY YOU</p>
        <h2>Daily levers</h2>
        <ul>
          {visibleLevers(levers, { personal, companion: role.mode === 'companion' }).map((lever) => (
            <li key={lever.key}>
              <strong>{lever.title}</strong>
              <p className="muted">{lever.description}</p>
              {lever.key === 'lights_out' && <p className="muted">Auto-tracked by the existing Lights Out receipt. No duplicate quest.</p>}
              {lever.key === 'money_move' && <p className="muted">{board?.moneyMove ? 'Verified today' : 'Not verified today'} · Owner-only; no amounts shown.</p>}
              {lever.key === 'clean_day' && <p className="muted">Clean streak: {board?.cleanStreak ?? 'unknown'} · An urge counts.</p>}
              {lever.kind === 'quest' && (lever.questId ? (
                <Link className="btn ghost" href="/quests" style={{ ...actionStyle, display: 'inline-flex', alignItems: 'center', padding: '0 14px' }}>Open My Quests</Link>
              ) : (
                <button className="btn ghost" type="button" style={actionStyle} disabled={busy} onClick={() => void enableLever(lever.key)}>Add to My Quests</button>
              ))}
              {lever.key === 'clean_day' && lever.enabled && (
                <div>
                  <button className="btn ghost" type="button" style={actionStyle} disabled={busy}
                    onClick={() => void supabase().rpc('life_lever_tick', { p_key: 'clean_day', p_kind: 'urge' }).then(({ error }) => { setMessage(error ? error.message : 'Urge recorded. It counts as a clean day.'); return load(); })}>Log an urge</button>
                  <button className="btn ghost" type="button" style={actionStyle} disabled={busy}
                    onClick={() => void supabase().rpc('life_lever_tick', { p_key: 'clean_day', p_kind: 'slip' }).then(({ error }) => { setMessage(error ? error.message : 'Slip recorded. No XP lost.'); return load(); })}>Log a slip</button>
                </div>
              )}
            </li>
          ))}
        </ul>
        <p className="muted">Daily levers are reusable quest templates, not a second task list. Completing a quest happens on My Quests.</p>
      </section>

      <details className="panel">
        <summary style={{ minHeight: 44, cursor: 'pointer' }}>Vision &amp; rules <span className="muted">· Only you</span></summary>
        <p>Anti-vision: {lifeMapText(board?.antiVision)}</p>
        <p>Vision: {lifeMapText(board?.vision)}</p>
        <p>Identity: {lifeMapText(board?.identity)}</p>
        <p>Constraints: {board?.constraints?.length ? board.constraints.join(' · ') : lifeMapText(null)}</p>
        <p className="muted">{board?.snapshots ?? 0} saved versions. Every explicit Save adds a dated snapshot.</p>
      </details>

      <button className="btn" type="button" style={actionStyle} onClick={beginEdit}>Review map</button>
      {message && <p className="message" role="status">{message}</p>}

      {editing && (
        <div role="presentation" onClick={(event) => { if (event.target === event.currentTarget) setEditing(false); }}
          style={{ position: 'fixed', inset: 0, zIndex: 1000, background: 'rgba(0,0,0,.72)', display: 'flex', alignItems: 'flex-end', justifyContent: 'center', padding: 12 }}>
          <section role="dialog" aria-modal="true" aria-labelledby="life-map-editor-title"
            style={{ width: '100%', maxWidth: 640, maxHeight: '88dvh', overflowY: 'auto', borderRadius: 12, padding: 20, background: '#17191f', border: '1px solid #383b44', boxSizing: 'border-box' }}>
            <h2 id="life-map-editor-title">Build your Life Map</h2>
            <p className="muted">Only you · Saving earns 0 XP.</p>
            {(['mission1y', 'antiVision', 'vision', 'identity'] as const).map((key) => (
              <label key={key}>{key === 'mission1y' ? 'One-year mission' : key === 'antiVision' ? 'Anti-vision' : key === 'vision' ? 'Vision' : 'Identity'}
                <textarea className="field" style={fieldStyle} maxLength={2000} placeholder={LIFE_MAP_PROMPTS[key]} value={draft[key]}
                  onChange={(event) => setDraft((current) => ({ ...current, [key]: event.target.value }))} />
              </label>
            ))}
            <label>Constraints
              <textarea className="field" style={fieldStyle} placeholder={LIFE_MAP_PROMPTS.constraints} value={draft.constraints}
                onChange={(event) => setDraft((current) => ({ ...current, constraints: event.target.value }))} />
            </label>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 16 }}>
              <button className="btn" type="button" style={{ ...actionStyle, flex: 1 }} disabled={busy} onClick={() => void save()}>Save</button>
              <button className="btn ghost" type="button" style={{ ...actionStyle, flex: 1 }} disabled={busy} onClick={() => setEditing(false)}>Cancel</button>
            </div>
          </section>
        </div>
      )}
    </main>
  );
}
