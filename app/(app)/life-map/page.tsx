'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { bossProgressLabel, LIFE_MAP_PROMPTS, lifeMapText } from '../../../lib/lifeMap';
import { supabase } from '../../../lib/supabase';

type Fight = {
  id: string;
  title: string;
  description: string | null;
  startsOn: string | null;
  endsOn: string | null;
  status: string;
  target: number | null;
  done: number;
};

type Board = {
  antiVision: string | null;
  vision: string | null;
  identity: string | null;
  mission1y: string | null;
  constraints: string[] | null;
  fights: Fight[];
};

const EMPTY = { antiVision: '', vision: '', identity: '', mission1y: '', constraints: '' };

export default function LifeMapPage() {
  const [board, setBoard] = useState<Board | null>(null);
  const [draft, setDraft] = useState(EMPTY);
  const [fightTitle, setFightTitle] = useState('');
  const [fightNote, setFightNote] = useState('');
  const [fightStart, setFightStart] = useState('');
  const [fightEnd, setFightEnd] = useState('');
  const [fightTarget, setFightTarget] = useState('');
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

  async function save(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    const { error } = await supabase().rpc('life_map_save', {
      p_anti: draft.antiVision,
      p_vision: draft.vision,
      p_identity: draft.identity,
      p_mission: draft.mission1y,
      p_constraints: draft.constraints.split('\n'),
    });
    setBusy(false);
    setMessage(error ? error.message : 'Life Map saved.');
    await load();
  }

  async function startFight(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    const target = fightTarget.trim() ? Number(fightTarget) : null;
    const { error } = await supabase().rpc('life_boss_start', {
      p_title: fightTitle,
      p_description: fightNote,
      p_start: fightStart || null,
      p_end: fightEnd || null,
      p_target: target,
    });
    setBusy(false);
    if (!error) {
      setFightTitle('');
      setFightNote('');
      setFightStart('');
      setFightEnd('');
      setFightTarget('');
    }
    setMessage(error ? error.message : 'Boss fight started.');
    await load();
  }

  async function finish(id: string, status: 'won' | 'abandoned') {
    setBusy(true);
    const { error } = await supabase().rpc('life_boss_finish', { p_id: id, p_status: status });
    setBusy(false);
    setMessage(error ? error.message : 'Boss fight updated.');
    await load();
  }

  const active = board?.fights.find((fight) => fight.status === 'active') ?? null;
  const history = (board?.fights ?? []).filter((fight) => fight.status !== 'active');

  return (
    <main className="wrap">
      <p className="eyebrow">LIFE ASCENSION</p>
      <h1>Life Map</h1>
      <p className="muted">Only you can see this. <Link href="/more">Back to More</Link></p>
      <form className="panel" onSubmit={(event) => void save(event)}>
        {([
          ['antiVision', 'Anti-vision'],
          ['vision', 'Vision'],
          ['identity', 'Identity'],
          ['mission1y', 'One-year mission'],
        ] as const).map(([key, label]) => (
          <label key={key}>
            {label}
            <p className="muted">{lifeMapText(board?.[key])}</p>
            <textarea className="field" maxLength={2000} placeholder={LIFE_MAP_PROMPTS[key]} value={draft[key]} onChange={(event) => setDraft((current) => ({ ...current, [key]: event.target.value }))} />
          </label>
        ))}
        <label>
          Constraints
          <p className="muted">{board?.constraints?.length ? board.constraints.join(' · ') : lifeMapText(null)}</p>
          <textarea className="field" placeholder={LIFE_MAP_PROMPTS.constraints} value={draft.constraints} onChange={(event) => setDraft((current) => ({ ...current, constraints: event.target.value }))} />
        </label>
        <button className="btn" type="submit" disabled={busy}>Save Life Map</button>
      </form>
      <section className="panel" aria-label="Boss fight">
        <h2>Boss fight</h2>
        {active ? (
          <article>
            <h3>{active.title}</h3>
            {active.description && <p>{active.description}</p>}
            <p>{bossProgressLabel(active.done, active.target)}</p>
            {active.target && active.target > 0 && (
              <div aria-hidden="true" style={{ height: 8, background: '#23252a' }}>
                <div style={{ height: 8, width: `${Math.min(100, Math.round((active.done / active.target) * 100))}%`, background: '#c9a227' }} />
              </div>
            )}
            <div className="actions">
              <button className="btn" type="button" disabled={busy} onClick={() => void finish(active.id, 'won')}>Mark won</button>
              <button className="btn ghost" type="button" disabled={busy} onClick={() => void finish(active.id, 'abandoned')}>Abandon</button>
            </div>
          </article>
        ) : (
          <form onSubmit={(event) => void startFight(event)}>
            <p>Not set yet</p>
            <label>Title<input className="field" maxLength={120} value={fightTitle} onChange={(event) => setFightTitle(event.target.value)} required /></label>
            <label>Description<input className="field" maxLength={2000} value={fightNote} onChange={(event) => setFightNote(event.target.value)} /></label>
            <label>Start<input className="field" type="date" value={fightStart} onChange={(event) => setFightStart(event.target.value)} /></label>
            <label>End<input className="field" type="date" value={fightEnd} onChange={(event) => setFightEnd(event.target.value)} /></label>
            <label>Target count<input className="field" type="number" min={1} value={fightTarget} onChange={(event) => setFightTarget(event.target.value)} /></label>
            <button className="btn" type="submit" disabled={busy}>Start boss fight</button>
          </form>
        )}
        {history.length > 0 && (
          <div aria-label="Past boss fights">
            <h2>History</h2>
            {history.map((fight) => <p key={fight.id}>{fight.title} · {fight.status} · {bossProgressLabel(fight.done, fight.target)}</p>)}
          </div>
        )}
      </section>
      {message && <p className="message" role="status">{message}</p>}
    </main>
  );
}
