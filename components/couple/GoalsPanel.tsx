'use client';

import { useCallback, useEffect, useState } from 'react';
import '../../app/couple.css';
import { COUPLE_GOAL_PACK, sanitizeGoal } from '../../lib/coupleGoalPack';
import { parseGoalsBoard, type GoalView } from '../../lib/coupleGoalView';
import { coupleMarkMessage } from '../../lib/coupleQuestView';
import { supabase } from '../../lib/supabase';
import { GoalSealSheet } from './GoalSealSheet';

const SEEN_KEY = 'la.goal-seal.seen';

function readSeen(): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const parsed = JSON.parse(window.localStorage.getItem(SEEN_KEY) ?? '[]') as unknown;
    return Array.isArray(parsed) ? parsed.filter((item): item is string => typeof item === 'string') : [];
  } catch {
    return [];
  }
}

function rememberSeal(id: string) {
  const next = [...new Set([...readSeen(), id])];
  window.localStorage.setItem(SEEN_KEY, JSON.stringify(next));
}

export function GoalsPanel({ compact = false }: { compact?: boolean } = {}) {
  const [goals, setGoals] = useState<GoalView[]>([]);
  const [template, setTemplate] = useState<(typeof COUPLE_GOAL_PACK)[number]['key']>(COUPLE_GOAL_PACK[0].key);
  const [reward, setReward] = useState('');
  const [target, setTarget] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [seal, setSeal] = useState<GoalView | null>(null);
  const [seen, setSeen] = useState<string[]>([]);

  const load = useCallback(async () => {
    const { data, error } = await supabase().rpc('couple_goals_board');
    if (error) {
      setMessage(error.message);
      return;
    }
    const next = parseGoalsBoard(data);
    setGoals(next);
    const known = readSeen();
    setSeen(known);
    const fresh = next.find((goal) => goal.status === 'completed' && !known.includes(goal.id));
    setSeal(fresh ?? null);
  }, []);

  useEffect(() => { void load(); }, [load]);

  async function start(event: React.FormEvent) {
    event.preventDefault();
    const pack = COUPLE_GOAL_PACK.find((goal) => goal.key === template);
    if (!pack) return;
    const today = new Date().toISOString().slice(0, 10);
    const problem = sanitizeGoal(pack.steps, reward, target || null, today);
    if (problem) {
      setMessage(problem);
      return;
    }
    setBusy(true);
    const { error } = await supabase().rpc('couple_goal_start', {
      p_key: pack.key,
      p_title: pack.title,
      p_steps: [...pack.steps],
      p_reward: reward.trim() || null,
      p_target: target || null,
    });
    setBusy(false);
    if (error) {
      setMessage(error.message);
      return;
    }
    setReward('');
    setTarget('');
    setMessage('Goal started.');
    await load();
  }

  async function mark(id: string) {
    setBusy(true);
    const { data, error } = await supabase().rpc('couple_quest_mark', { p_quest: id });
    setBusy(false);
    setMessage(error ? error.message : coupleMarkMessage(data));
    await load();
  }

  async function archive(id: string) {
    setBusy(true);
    const { error } = await supabase().rpc('couple_goal_archive', { p_goal: id });
    setBusy(false);
    if (error) setMessage(error.message);
    await load();
  }

  const completed = goals.filter((goal) => goal.status === 'completed');

  const startForm = (
      <form onSubmit={(event) => void start(event)}>
        <label htmlFor="goal-template">Start a goal</label>
        <select id="goal-template" className="field" value={template} onChange={(event) => setTemplate(event.target.value as typeof template)}>
          {COUPLE_GOAL_PACK.map((goal) => <option key={goal.key} value={goal.key}>{goal.title}</option>)}
        </select>
        <label htmlFor="goal-reward">A real-life reward, if you want one</label>
        <input id="goal-reward" className="field" maxLength={200} value={reward} onChange={(event) => setReward(event.target.value)} />
        <label htmlFor="goal-target">Target date</label>
        <input id="goal-target" className="field" type="date" value={target} onChange={(event) => setTarget(event.target.value)} />
        <button className="btn" type="submit" disabled={busy}>Start this goal</button>
      </form>
  );

  return (
    <section className="couple-card" aria-label="Goals">
      <p className="couple-kicker">Together</p>
      <h2>Goals</h2>
      {goals.length === 0 && <p>Big plans begin with one small step.</p>}
      {compact ? <details className="together-disclosure"><summary>Start a goal</summary>{startForm}</details> : startForm}
      {seal && !seen.includes(seal.id) && (
        <GoalSealSheet title={seal.title} rewardText={seal.rewardText} onClose={() => {
          rememberSeal(seal.id);
          setSeen(readSeen());
          setSeal(null);
        }} />
      )}
      {goals.filter((goal) => goal.status === 'active').map((goal) => (
        <article key={goal.id} className="couple-card">
          <h2>{goal.title}</h2>
          <p className="muted">{goal.done}/{goal.total}{goal.targetDate ? ` · target ${goal.targetDate}` : ''}</p>
          <ol className="couple-steps">
            {goal.steps.map((step) => (
              <li key={step.id}>
                {step.title}
                {step.state === 'done' ? ' · done' : step.state === 'locked' ? ` · ${step.lockReason ?? 'Finish the earlier step first'}` : (
                  <>
                    {' · '}
                    <button className="btn" type="button" disabled={busy || step.myDone} onClick={() => void mark(step.id)}>
                      {step.myDone ? 'Marked' : 'Mark my part'}
                    </button>
                    <span className="muted">{step.partnerDone ? 'Partner marked done' : 'Partner still open'}</span>
                  </>
                )}
              </li>
            ))}
          </ol>
          <button className="btn ghost" type="button" disabled={busy} onClick={() => void archive(goal.id)}>Archive</button>
        </article>
      ))}
      {completed.length > 0 && (
        <div aria-label="Goal seals">
          <h2>Goal seals</h2>
          {completed.map((goal) => (
            <p key={goal.id}>{goal.title}{goal.completedAt ? ` · ${goal.completedAt.slice(0, 10)}` : ''}{goal.rewardText ? ` · Your reward: ${goal.rewardText}` : ''}</p>
          ))}
        </div>
      )}
      {message && <p className="message" role="status">{message}</p>}
    </section>
  );
}
