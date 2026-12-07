'use client';

import { useCallback, useEffect, useState } from 'react';
import '../../app/couple.css';
import { CoupleQuestBrowser } from '../../components/couple/CoupleQuestBrowser';
import { DatePlanner } from '../../components/couple/DatePlanner';
import { SundayRecapCard } from '../../components/couple/SundayRecapCard';
import { COUPLE_QUEST_PACK } from '../../lib/coupleQuestPack';
import { partnerLabel } from '../../lib/dateNightView';
import type { RecapFacts } from '../../lib/recapTemplate';
import { isSundayGameDay } from '../../lib/coupleRecap';
import { shieldLabel } from '../../lib/streakShield';
import { gameDayParts } from '../../lib/questStreak';
import { supabase } from '../../lib/supabase';

type Step = { id: string; position: number; title: string; done: boolean };
type Quest = {
  id: string;
  title: string;
  description: string | null;
  cadence: string;
  kind: string;
  dueAt: string | null;
  myDone: boolean;
  partnerDone: boolean;
  awarded: boolean;
  steps: Step[];
};
type Board = { role: string; companionXp: number; quests: Quest[] };

const previewRecap: RecapFacts = {
  weekStart: '2026-11-08',
  weekEnd: '2026-11-15',
  connorXp: 0,
  connorLevel: 1,
  izzyXp: 0,
  izzyLevel: 1,
  coupleQuestsCompleted: 0,
  bestMomentTitle: null,
  coupleQuestTitle: null,
  unlockNames: [],
  nextQuestTitle: 'A walk without phones',
  seed: 'preview',
};

const PREVIEW_QUESTS: Quest[] = COUPLE_QUEST_PACK.slice(0, 4).map((quest, index) => ({
  id: `preview-${index}`,
  title: quest.title,
  description: quest.description,
  cadence: quest.cadence,
  kind: 'shared',
  dueAt: null,
  myDone: index === 0,
  partnerDone: false,
  awarded: false,
  steps: [],
}));

export default function TogetherQuestPanel({ plansOnly = false, viewer = 'owner' }: { plansOnly?: boolean; viewer?: 'owner' | 'companion' }) {
  const [section, setSection] = useState<'tasks'|'dates'|'recap'>('tasks');
  const [preview, setPreview] = useState(false);
  const [ready, setReady] = useState(false);
  const [board, setBoard] = useState<Board | null>(null);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const sunday = isSundayGameDay(gameDayParts(new Date()).date);

  const load = useCallback(async () => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('preview') === '1') {
      setPreview(true);
      setBoard({ role: 'adventurer', companionXp: 10, quests: PREVIEW_QUESTS });
      setReady(true);
      return;
    }
    const { data, error } = await supabase().rpc('couple_board');
    if (error) {
      setMessage(error.message);
      setBoard(null);
    } else {
      setBoard(data as Board);
    }
    setReady(true);
  }, []);

  useEffect(() => { void load(); }, [load]);

  async function addPack() {
    setBusy(true);
    setMessage('');
    const { data, error } = await supabase().rpc('couple_add_quest_pack');
    setBusy(false);
    if (error) { setMessage(error.message); return; }
    const row = data as { added?: number; skipped?: number };
    setMessage(`Added ${row.added ?? 0}. Skipped ${row.skipped ?? 0} already on your list.`);
    await load();
  }

  async function mark(id: string) {
    if (preview) return;
    setBusy(true);
    setMessage('');
    const { data, error } = await supabase().rpc('couple_quest_mark', { p_quest: id });
    setBusy(false);
    if (error) { setMessage(error.message); return; }
    const row = data as { awarded?: boolean; already?: boolean; connorXp?: number; izzyXp?: number };
    if (row.awarded) setMessage('Both parts are done. XP stays on each account.');
    else if (row.already) setMessage('Already awarded for this period.');
    else setMessage('Your part is marked. It awards when you both finish.');
    await load();
  }

  async function finishStep(id: string) {
    if (preview) return;
    setBusy(true);
    const { error } = await supabase().rpc('couple_step_done', { p_step: id });
    setBusy(false);
    if (error) setMessage(error.message);
    await load();
  }

  if (!ready) return <section className="couple-page workspace-together"><p role="status">Loading…</p></section>;

  return (
    <section className="couple-page workspace-together">
      {!plansOnly && <header className="workspace-list-heading"><h2>Together</h2><span className="muted">Your shared space</span></header>}
      {!plansOnly && <nav className="quest-time-nav" aria-label="Together sections">{([['tasks','Shared tasks'],['dates','Date night'],['recap','Recap']] as const).map(([id,label])=><button key={id} type="button" aria-pressed={section===id} onClick={()=>setSection(id)}>{label}</button>)}</nav>}
      {preview && <p className="preview-banner" role="status">Layout preview. Sign in to use your bond.</p>}
      {preview && <p className="streak-shield" role="status">{shieldLabel('used', { doneToday: false })}</p>}
      {(plansOnly || section==='recap') && (sunday || preview) && (
        <section className="couple-card" aria-label="Sunday recap">
          {preview ? <SundayRecapCard previewFacts={previewRecap} viewer={plansOnly ? 'companion' : viewer} /> : <SundayRecapCard viewer={plansOnly ? 'companion' : viewer} />}
        </section>
      )}
      {!plansOnly && section==='tasks' && <CoupleQuestBrowser />}
      {!plansOnly && section==='tasks'&&<details className="workspace-disclosure"><summary>Add shared task ideas</summary><section className="couple-card" aria-label="Starter pack">
        <h2>Starter pack</h2>
        <p className="muted">Fifteen shared quests. A second tap skips titles you already have.</p>
        <button className="btn" type="button" disabled={busy || preview} onClick={() => void addPack()}>Add the 15</button>
      </section></details>}
      {(plansOnly || section==='dates') && (
        <DatePlanner partnerName={partnerLabel(board?.role, null)} preview={preview} onChanged={() => void load()} />
      )}
      {(plansOnly || section==='recap')&&!sunday&&!preview&&<p className="workspace-empty">Your weekly recap opens Sunday at 5 AM Chicago time.</p>}
      {!plansOnly && section==='tasks'&&<section aria-label="Shared quests">
        <h2>Shared quests</h2>
        {(board?.quests ?? []).length === 0 && <p className="muted">Nothing shared yet.</p>}
        {(board?.quests ?? []).map((quest) => (
          <article className="couple-card" key={quest.id}>
            <p className="couple-meta">{quest.cadence}{quest.kind === 'date_night' ? ' · date night' : ''}</p>
            <h2>{quest.title}</h2>
            {quest.description && <p>{quest.description}</p>}
            {quest.dueAt && <p className="muted">Due {new Date(quest.dueAt).toLocaleString()}</p>}
            <p className="muted">{quest.myDone ? 'You marked done' : 'Your part is open'} · {quest.partnerDone ? 'Partner marked done' : 'Partner still open'}{quest.awarded ? ' · Awarded' : ''}</p>
            {quest.steps.length > 0 && (
              <ol className="couple-steps">
                {quest.steps.map((step) => (
                  <li key={step.id}>
                    {step.title}
                    {step.done ? ' · done' : (
                      <button className="btn ghost" type="button" disabled={busy || preview} onClick={() => void finishStep(step.id)}>Mark step</button>
                    )}
                  </li>
                ))}
              </ol>
            )}
            <div className="couple-actions">
              <button className="btn" type="button" disabled={busy || preview || quest.myDone} onClick={() => void mark(quest.id)}>
                {quest.myDone ? 'Marked' : 'Mark my part'}
              </button>
            </div>
          </article>
        ))}
      </section>}
      {message && <p className="message" role="status">{message}</p>}
    </section>
  );
}
