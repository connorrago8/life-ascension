'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import '../../app/habits.css';
import { HABITS, HABIT_BY_KEY, type HabitKey } from '../../lib/habits/config';
import { parseHabitsState, type EvaluateResult, type HabitsState, type LogResult } from '../../lib/habits/api';
import { habitRowView, logMessage, shiftIso, tierUpMessage } from '../../lib/habits/view';
import { tierDef, goalText } from '../../lib/habits/progress';
import { supabase } from '../../lib/supabase';
import { useCompanionRole } from '../useCompanionRole';

/**
 * Core Habits section of the quest board. Owner only: it renders nothing for the companion (Izzy),
 * and every RPC refuses a companion session too. XP rules live in SQL (core_habit_apply).
 */
export function CoreHabits() {
  const role = useCompanionRole();
  const owner = role.status === 'ready' && role.mode === 'adventurer';
  const [state, setState] = useState<HabitsState | null>(null);
  const [message, setMessage] = useState('');
  const [tierUp, setTierUp] = useState('');
  const [busy, setBusy] = useState('');
  const inFlight = useRef(false);

  const load = useCallback(async () => {
    const client = supabase();
    const evaluated = await client.rpc('core_habits_evaluate');
    const found = evaluated.error ? null : (evaluated.data as EvaluateResult | null);
    if (found && found.xp_awarded > 0) setMessage('Auto-tracked habits earned +' + found.xp_awarded + ' XP.');
    const read = await client.rpc('core_habits_state');
    const next = read.error ? null : parseHabitsState(read.data);
    setState(next);
    const ups = (found?.tier_ups ?? []).map((key) => {
      const habit = HABIT_BY_KEY[key as HabitKey];
      const row = next?.habits.find((item) => item.habit_key === key);
      return habit && row ? tierUpMessage(habit, row.tier) : '';
    }).filter(Boolean);
    if (ups.length > 0) setTierUp(ups.join(' '));
  }, []);

  useEffect(() => { if (owner) void load(); }, [owner, load]);

  async function log(key: HabitKey, value: number) {
    if (inFlight.current || !state) return;
    inFlight.current = true;
    const habit = HABIT_BY_KEY[key];
    const view = habitRowView(state.habits.find((item) => item.habit_key === key)!, state.today);
    setBusy(key + ':' + value);
    setMessage('');
    setTierUp('');
    try {
      const day = view.logDayOffset ? shiftIso(state.today, view.logDayOffset) : state.today;
      const { data, error } = await supabase().rpc('core_habits_log', {
        p_habit: key, p_value: value, p_day: day, p_request_id: crypto.randomUUID(), p_source: 'manual',
      });
      if (error || !data) { setMessage('Could not save that log. Nothing changed.'); return; }
      const result = data as LogResult;
      setMessage(logMessage(habit, result));
      if (result.tier_up && result.tier) setTierUp(tierUpMessage(habit, result.tier));
      const read = await supabase().rpc('core_habits_state');
      setState(read.error ? null : parseHabitsState(read.data));
    } catch {
      setMessage('Could not save that log. Nothing changed.');
    } finally {
      inFlight.current = false;
      setBusy('');
    }
  }

  if (!owner) return null;
  return (
    <details className="ascension-section ch-section" data-accent="cyan" data-testid="core-habits" open>
      <summary>Core habits</summary>
      <p className="muted ch-intro">Start small. Each habit steps up as you keep it going. Only you see these.</p>
      {tierUp && <p className="message ch-tierup" role="status" data-testid="ch-tierup">Tier up! {tierUp}</p>}
      {message && <p className="message" role="status" data-testid="ch-message">{message}</p>}
      {!state && <p className="muted" role="status">Loading habits…</p>}
      <ul className="ascension-rows">
        {state && HABITS.map((habit) => {
          const row = state.habits.find((item) => item.habit_key === habit.key);
          if (!row) return null;
          const view = habitRowView(row, state.today);
          return (
            <li key={habit.key} className="ascension-row ch-row" data-habit={habit.key} data-tier={view.tier} data-met={view.met ? 'true' : 'false'}>
              <div className="ch-main">
                <strong>{habit.title} <span className="ch-tier" data-testid={'ch-tier-' + habit.key}>Tier {view.tier}/{view.tierCount}</span></strong>
                <span className="muted">{view.goal}</span>
                <span className="ch-dots" role="img" aria-label={view.progress.done + ' of ' + view.progress.goal + (habit.cadence === 'month' ? ' this month' : ' this week')}>
                  {Array.from({ length: view.progress.goal }, (_, index) => <i key={index} className={index < view.progress.done ? 'on' : ''} />)}
                  <small data-testid={'ch-progress-' + habit.key}>{view.progress.done}/{view.progress.goal} {habit.cadence === 'month' ? 'this month' : 'this week'}{view.met ? ' · goal met' : ''}</small>
                </span>
                {view.todayDone && <span className="ch-today">{habit.key === 'sleep' ? 'Last night counted' : 'Counted today'}</span>}
                {view.tierUpPending && <span className="ch-pending">Tier {view.tier} starts next {habit.cadence}</span>}
              </div>
              <div className="ch-chips" role="group" aria-label={habit.logLabel}>
                {view.chips.map((chip) => (
                  <button key={chip.value} type="button" className="btn ch-chip" disabled={!!busy} data-testid={'ch-log-' + habit.key + '-' + chip.value}
                    onClick={() => { void log(habit.key, chip.value); }}>
                    {busy === habit.key + ':' + chip.value ? 'Saving…' : chip.label}
                  </button>
                ))}
              </div>
              <details className="ch-ladder">
                <summary>Tiers</summary>
                <ol>
                  {habit.tiers.map((_, index) => (
                    <li key={index} className={index + 1 === view.tier ? 'now' : index + 1 < view.tier ? 'done' : ''}>
                      {goalText(habit, index + 1)}
                      <small> · {tierDef(habit, index + 1).bonusXp + tierDef(habit, index + 1).eventXp * tierDef(habit, index + 1).goal} XP max</small>
                    </li>
                  ))}
                </ol>
                <p className="muted">{view.xpLine}</p>
                {view.next && <p className="muted">{view.next}</p>}
              </details>
            </li>
          );
        })}
      </ul>
    </details>
  );
}
