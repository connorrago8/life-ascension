'use client';

import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import '../../../golf.css';
import { supabase } from '../../../../lib/supabase';
import { useCompanionRole } from '../../../../components/useCompanionRole';
import { useGolfData } from '../../../../components/golf/useGolfData';
import { blankForm, buildRoundPayload, formFromRound, formTotal, resizeHoles, type HoleInput, type RoundForm } from '../../../../lib/golf/form';
import { golfToday } from '../../../../lib/golf/form';

type Status = { kind: 'idle' } | { kind: 'saving' } | { kind: 'error'; message: string } | { kind: 'saved'; message: string };

const TRI: { value: '' | 'hit' | 'miss'; label: string }[] = [{ value: '', label: '–' }, { value: 'hit', label: '✓' }, { value: 'miss', label: '✗' }];

export default function GolfLogPage() {
  const role = useCompanionRole();
  const { data, reload } = useGolfData();
  const today = golfToday();
  const [roundId, setRoundId] = useState<string | null>(null);
  const [form, setForm] = useState<RoundForm>(() => blankForm(today));
  const [loadedId, setLoadedId] = useState<string | null>(null);
  const [status, setStatus] = useState<Status>({ kind: 'idle' });
  const [photoUrl, setPhotoUrl] = useState<string | null>(null);

  useEffect(() => { setRoundId(new URLSearchParams(window.location.search).get('id')); }, []);
  const round = useMemo(() => (data.status === 'ready' && roundId ? data.rounds.find((r) => r.id === roundId) ?? null : null), [data, roundId]);
  useEffect(() => {
    if (!round || loadedId === round.id) return;
    setForm(formFromRound(round, today));
    setLoadedId(round.id);
    if (round.photo_path) {
      fetch('/api/golf/scorecard?round=' + encodeURIComponent(round.id), { cache: 'no-store' })
        .then((r) => (r.ok ? r.json() : null)).then((j: { url?: string } | null) => setPhotoUrl(j?.url ?? null)).catch(() => setPhotoUrl(null));
    }
  }, [round, loadedId, today]);

  if (role.status === 'loading' || data.status === 'loading') return <main className="wrap"><p role="status">Loading…</p></main>;
  if (role.mode === 'companion') return <main className="wrap"><h1>Golf mode</h1><p className="muted">Golf mode is on the adventurer account for now.</p></main>;
  if (data.status !== 'ready') return <main className="wrap"><p role="alert">Sign in to log a round.</p></main>;
  if (roundId && !round) return <main className="wrap"><p role="alert">That round isn't available.</p><Link href="/golf">Back to golf</Link></main>;

  const isDraft = round?.status === 'draft';
  const parseNote = isDraft && typeof round?.draft?.parse_note === 'string' ? round.draft.parse_note : null;
  const total = formTotal(form);
  const par = form.holeInputs.reduce((sum, h) => sum + (Number(h.par) || 0), 0);
  const set = (patch: Partial<RoundForm>) => setForm((f) => ({ ...f, ...patch }));
  const setHole = (i: number, patch: Partial<HoleInput>) => setForm((f) => ({ ...f, holeInputs: f.holeInputs.map((h, j) => (j === i ? { ...h, ...patch } : h)) }));

  async function save() {
    const built = buildRoundPayload(form, today);
    if (!built.ok) { setStatus({ kind: 'error', message: built.error }); return; }
    setStatus({ kind: 'saving' });
    const { data: res, error } = await supabase().rpc('golf_save_round', { p_round: built.payload });
    if (error) { setStatus({ kind: 'error', message: error.message || 'The round was not saved.' }); return; }
    const r = res as { id: string; xp_awarded: number; already: boolean; capped: boolean };
    const message = r.xp_awarded > 0 ? 'Round saved. +' + r.xp_awarded + ' XP.'
      : r.already ? 'Round updated. XP for this round was already paid.'
      : r.capped ? 'Round saved. Daily golf XP cap reached, so no XP this time.' : 'Round saved.';
    setStatus({ kind: 'saved', message });
    setForm((f) => ({ ...f, id: r.id }));
    if (!roundId) { setRoundId(r.id); setLoadedId(r.id); window.history.replaceState(null, '', '/golf/log?id=' + r.id); }
    void reload();
  }

  async function discard() {
    if (!round) return;
    const res = await fetch('/api/golf/scorecard?round=' + encodeURIComponent(round.id), { method: 'DELETE' });
    if (res.ok) window.location.assign('/golf');
    else setStatus({ kind: 'error', message: 'The draft could not be discarded.' });
  }

  return (
    <main className="wrap golf-page" data-testid="golf-log">
      <p className="eyebrow">GOLF MODE</p>
      <h1>{isDraft ? 'Review scorecard' : round ? 'Edit round' : 'Log a round'}</h1>
      {isDraft && (
        <section className="panel" aria-label="Scorecard photo">
          {photoUrl ? <img className="golf-photo" src={photoUrl} alt="Your scorecard photo" data-testid="golf-photo" /> : <p className="muted">Loading photo…</p>}
          {parseNote && <p className="golf-fine" data-testid="golf-parse-note">{parseNote}</p>}
        </section>
      )}
      <section className="panel golf-form" aria-label="Round details">
        <label>Course<input value={form.courseName} maxLength={120} onChange={(e) => set({ courseName: e.target.value })} name="course" placeholder="Course name" /></label>
        <div className="golf-row">
          <label>Date<input type="date" value={form.playedOn} max={today} onChange={(e) => set({ playedOn: e.target.value })} name="played_on" /></label>
          <label>Tees<input value={form.tees} maxLength={40} onChange={(e) => set({ tees: e.target.value })} name="tees" placeholder="Optional" /></label>
        </div>
        <div className="golf-row">
          <label>Course rating<input inputMode="decimal" value={form.rating} onChange={(e) => set({ rating: e.target.value })} name="rating" placeholder="e.g. 71.2" /></label>
          <label>Slope<input inputMode="numeric" value={form.slope} onChange={(e) => set({ slope: e.target.value })} name="slope" placeholder="e.g. 128" /></label>
        </div>
        <div className="golf-toggle" role="group" aria-label="Holes">
          {[18, 9].map((n) => <button key={n} type="button" className={form.holes === n ? 'on' : ''} aria-pressed={form.holes === n} onClick={() => setForm((f) => resizeHoles(f, n as 9 | 18))}>{n} holes</button>)}
        </div>
        {!isDraft && (
          <div className="golf-toggle" role="group" aria-label="Entry mode">
            <button type="button" className={form.entryMode === 'holes' ? 'on' : ''} aria-pressed={form.entryMode === 'holes'} onClick={() => set({ entryMode: 'holes' })}>Hole by hole</button>
            <button type="button" className={form.entryMode === 'total' ? 'on' : ''} aria-pressed={form.entryMode === 'total'} onClick={() => set({ entryMode: 'total' })}>Total only</button>
          </div>
        )}
        {form.entryMode === 'total' ? (
          <label>Total score<input inputMode="numeric" value={form.totalScore} onChange={(e) => set({ totalScore: e.target.value })} name="total" /></label>
        ) : (
          <div className="golf-holes" data-testid="golf-holes">
            <div className="golf-hole golf-hole-head" aria-hidden="true"><span>#</span><span>Par</span><span>Score</span><span>FIR</span><span>GIR</span><span>Putts</span><span>Pen</span></div>
            {form.holeInputs.map((h, i) => (
              <div className="golf-hole" key={i} data-hole={i + 1}>
                <span>{i + 1}</span>
                <select aria-label={'Hole ' + (i + 1) + ' par'} value={h.par} onChange={(e) => setHole(i, { par: e.target.value, fairway: e.target.value === '3' ? '' : h.fairway })}>
                  {['3', '4', '5', '6'].map((p) => <option key={p} value={p}>{p}</option>)}
                </select>
                <input aria-label={'Hole ' + (i + 1) + ' score'} inputMode="numeric" value={h.strokes} onChange={(e) => setHole(i, { strokes: e.target.value })} />
                <select aria-label={'Hole ' + (i + 1) + ' fairway'} value={h.fairway} disabled={h.par === '3'} onChange={(e) => setHole(i, { fairway: e.target.value as HoleInput['fairway'] })}>
                  {TRI.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
                </select>
                <select aria-label={'Hole ' + (i + 1) + ' green in regulation'} value={h.gir} onChange={(e) => setHole(i, { gir: e.target.value as HoleInput['gir'] })}>
                  {TRI.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
                </select>
                <input aria-label={'Hole ' + (i + 1) + ' putts'} inputMode="numeric" value={h.putts} onChange={(e) => setHole(i, { putts: e.target.value })} />
                <input aria-label={'Hole ' + (i + 1) + ' penalties'} inputMode="numeric" value={h.penalties} onChange={(e) => setHole(i, { penalties: e.target.value })} />
              </div>
            ))}
          </div>
        )}
        <p className="golf-total" data-testid="golf-total">Total: {total ?? '—'}{form.entryMode === 'holes' ? ' · Par ' + par : ''}</p>
        <button className="btn" type="button" onClick={() => { void save(); }} disabled={status.kind === 'saving'}>{status.kind === 'saving' ? 'Saving…' : isDraft ? 'Confirm and save round' : 'Save round'}</button>
        {isDraft && <button className="btn ghost" type="button" onClick={() => { void discard(); }}>Discard draft and photo</button>}
        {status.kind === 'error' && <p role="alert" className="golf-error">{status.message}</p>}
        {status.kind === 'saved' && <p role="status" data-testid="golf-save-status">{status.message} <Link href="/golf">See stats</Link></p>}
      </section>
      <p className="foot"><Link href="/golf">Golf season</Link></p>
    </main>
  );
}
