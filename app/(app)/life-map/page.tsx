'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { DAILY_LEVERS } from '../../../lib/lifeLevers';
import { LIFE_MAP_PROMPTS, lifeMapText, milestoneProgress } from '../../../lib/lifeMap';
import { supabase } from '../../../lib/supabase';

type Milestone = { id: string; title: string; condition: string | null; weight: number; done: boolean; evidence: string[] };
type Fight = {
  id: string; title: string; description: string | null; startsOn: string | null; endsOn: string | null;
  status: string; reflection: string | null; milestones: Milestone[];
};
type Board = {
  antiVision: string | null; vision: string | null; identity: string | null; mission1y: string | null;
  constraints: string[] | null; snapshots: number; cleanStreak: number; moneyMove: boolean;
  levers: { key: string; title: string }[]; fights: Fight[];
};

const EMPTY = { antiVision: '', vision: '', identity: '', mission1y: '', constraints: '' };

export default function LifeMapPage() {
  const [board, setBoard] = useState<Board | null>(null);
  const [draft, setDraft] = useState(EMPTY);
  const [editing, setEditing] = useState(false);
  const [fightTitle, setFightTitle] = useState('');
  const [stone, setStone] = useState('');
  const [changed, setChanged] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const { data, error } = await supabase().rpc('life_map_board');
    if (error || !data || typeof data !== 'object') {
      setMessage(error?.message ?? 'Life Map did not load.');
      return;
    }
    const next = data as Board;
    setBoard(next);
    setDraft({
      antiVision: next.antiVision ?? '',
      vision: next.vision ?? '',
      identity: next.identity ?? '',
      mission1y: next.mission1y ?? '',
      constraints: (next.constraints ?? []).join('\n'),
    });
  }, []);

  useEffect(() => { void load(); }, [load]);

  async function save() {
    setBusy(true);
    const { error } = await supabase().rpc('life_map_save', {
      p_anti: draft.antiVision, p_vision: draft.vision, p_identity: draft.identity,
      p_mission: draft.mission1y, p_constraints: draft.constraints.split('\n'),
    });
    setBusy(false);
    setMessage(error ? error.message : 'Life Map saved.');
    if (!error) setEditing(false);
    await load();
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

  const active = board?.fights.find((fight) => fight.status === 'active') ?? null;
  const progress = milestoneProgress((active?.milestones ?? []).map((row) => ({ weight: row.weight, done: row.done })));
  const empty = !board?.mission1y && !active;

  return (
    <main className="wrap">
      <p className="eyebrow">LIFE ASCENSION</p>
      <h1>Life Map</h1>
      <p className="muted">Only you. <Link href="/more">Back to More</Link></p>
      {empty && <p>Your map starts with the direction you choose.</p>}
      <section className="panel" aria-label="One-year mission">
        <h2>One-year mission</h2>
        <p>{lifeMapText(board?.mission1y)}</p>
      </section>
      <section className="panel" aria-label="Boss fight">
        <h2>Boss fight</h2>
        {active ? (
          <article>
            <h3>{active.title}</h3>
            <p>{progress ? progress.label : 'Not set yet'}</p>
            {progress && (
              <div aria-hidden="true" style={{ height: 8, background: '#23252a' }}>
                <div style={{ height: 8, width: `${Math.round((progress.done / progress.total) * 100)}%`, background: '#c9a227' }} />
              </div>
            )}
            <ul>
              {(active.milestones ?? []).map((row) => (
                <li key={row.id}>
                  {row.title}{row.done ? ' · done' : ''}
                  <button className="btn ghost" type="button" style={{ minHeight: 44 }} disabled={busy} onClick={() => void supabase().rpc('life_milestone_check', { p_id: row.id, p_done: !row.done }).then(() => load())}>
                    {row.done ? 'Reopen' : 'Mark complete'}
                  </button>
                  {row.evidence.length > 0 && <p className="muted">Evidence: {row.evidence.join(', ')}</p>}
                </li>
              ))}
            </ul>
            <form onSubmit={(event) => {
              event.preventDefault();
              setBusy(true);
              void supabase().rpc('life_milestone_add', { p_fight: active.id, p_title: stone, p_condition: null, p_due: null, p_weight: 1 })
                .then(({ error }) => { setBusy(false); setMessage(error ? error.message : 'Milestone added.'); if (!error) setStone(''); return load(); });
            }}>
              <label>Milestone<input className="field" value={stone} onChange={(event) => setStone(event.target.value)} /></label>
              <button className="btn" type="submit" style={{ minHeight: 44 }} disabled={busy || !stone.trim()}>Add milestone</button>
            </form>
            <label>What changed?<textarea className="field" value={changed} onChange={(event) => setChanged(event.target.value)} /></label>
            <button className="btn" type="button" style={{ minHeight: 44 }} disabled={busy || !changed.trim()} onClick={() => void supabase().rpc('life_boss_reflect', { p_id: active.id, p_status: 'won', p_reflection: changed }).then(({ error }) => { setMessage(error ? error.message : 'Boss fight updated.'); return load(); })}>Mark won</button>
          </article>
        ) : (
          <form onSubmit={(event) => void startFight(event)}>
            <p>Not set yet</p>
            <label>Title<input className="field" value={fightTitle} onChange={(event) => setFightTitle(event.target.value)} required /></label>
            <button className="btn" type="submit" style={{ minHeight: 44 }} disabled={busy}>Start boss fight</button>
          </form>
        )}
      </section>
      <section className="panel" aria-label="Daily levers">
        <h2>Daily levers</h2>
        <ul>
          {DAILY_LEVERS.map((lever) => (
            <li key={lever.key}>
              {lever.title}
              {lever.key === 'lights_out' && <span className="muted"> · Uses the existing Lights Out record</span>}
              {lever.key === 'money_move' && <span className="muted"> · {board?.moneyMove ? 'Verified today' : 'Not verified today'}</span>}
              {lever.key === 'clean_day' && <span className="muted"> · Clean streak {board?.cleanStreak ?? 'unknown'}</span>}
              {lever.key !== 'lights_out' && lever.key !== 'money_move' && (
                <button className="btn ghost" type="button" style={{ minHeight: 44 }} disabled={busy} onClick={() => void supabase().rpc('life_lever_enable', { p_key: lever.key, p_title: lever.title }).then(() => supabase().rpc('life_lever_tick', { p_key: lever.key, p_kind: 'done' })).then(() => load())}>Tick</button>
              )}
              {lever.key === 'clean_day' && (
                <>
                  <button className="btn ghost" type="button" style={{ minHeight: 44 }} disabled={busy} onClick={() => void supabase().rpc('life_lever_tick', { p_key: 'clean_day', p_kind: 'urge' }).then(() => load())}>Urge rule</button>
                  <button className="btn ghost" type="button" style={{ minHeight: 44 }} disabled={busy} onClick={() => void supabase().rpc('life_lever_tick', { p_key: 'clean_day', p_kind: 'slip' }).then(() => load())}>Slip</button>
                </>
              )}
            </li>
          ))}
        </ul>
      </section>
      <details className="panel">
        <summary style={{ minHeight: 44 }}>Vision and rules</summary>
        <p>Anti-vision: {lifeMapText(board?.antiVision)}</p>
        <p>Vision: {lifeMapText(board?.vision)}</p>
        <p>Identity: {lifeMapText(board?.identity)}</p>
        <p>Constraints: {board?.constraints?.length ? board.constraints.join(' · ') : lifeMapText(null)}</p>
        <p className="muted">{board?.snapshots ?? 0} saved versions. Saving adds a dated copy.</p>
        {editing ? (
          <form onSubmit={(event) => { event.preventDefault(); void save(); }}>
            {(['antiVision', 'vision', 'identity', 'mission1y'] as const).map((key) => (
              <label key={key}>{key}<textarea className="field" placeholder={LIFE_MAP_PROMPTS[key]} value={draft[key]} onChange={(event) => setDraft((current) => ({ ...current, [key]: event.target.value }))} /></label>
            ))}
            <label>Constraints<textarea className="field" placeholder={LIFE_MAP_PROMPTS.constraints} value={draft.constraints} onChange={(event) => setDraft((current) => ({ ...current, constraints: event.target.value }))} /></label>
            <button className="btn" type="submit" style={{ minHeight: 44 }} disabled={busy}>Save</button>
            <button className="btn ghost" type="button" style={{ minHeight: 44 }} onClick={() => setEditing(false)}>Cancel</button>
          </form>
        ) : (
          <button className="btn" type="button" style={{ minHeight: 44 }} onClick={() => setEditing(true)}>{empty ? 'Build my map' : 'Review map'}</button>
        )}
      </details>
      {message && <p className="message" role="status">{message}</p>}
    </main>
  );
}
