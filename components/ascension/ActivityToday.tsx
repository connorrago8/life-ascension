'use client';

import { useEffect, useState } from 'react';
import { supabase } from '../../lib/supabase';

type Overview = {
  game_day: string; steps: number; step_goal: number;
  active_calories: number | null; activity_score: number | null;
  active_minutes: number | null; active_minutes_goal: number;
  workout_count: number | null; workout_minutes: number | null; workout_min_minutes: number;
  steps_xp: number; move_xp: number; earned_xp: number; earned: string[]; sources: string[];
};

const SOURCE_LABEL: Record<string, string> = { oura: 'Oura', whoop: 'WHOOP', apple_health: 'Apple Health' };

/** Today's steps and activity from connected devices, with the goals and what was earned. Read only. */
export function ActivityToday({ refreshKey = 0 }: { refreshKey?: number }) {
  const [data, setData] = useState<Overview | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let live = true;
    void supabase().rpc('activity_overview').then(({ data: row, error }) => {
      if (!live) return;
      if (error || !row) { setFailed(true); return; }
      setFailed(false);
      setData(row as Overview);
    });
    return () => { live = false; };
  }, [refreshKey]);

  if (failed) return null;
  if (!data) return <p className="muted">Loading activity…</p>;
  const noData = data.sources.length === 0 && data.steps === 0;
  const stepsDone = data.earned.includes('steps');
  const moveDone = data.earned.includes('move');
  return (
    <section className="panel" aria-label="Activity today" data-testid="activity-today">
      <h3>Activity today</h3>
      {noData
        ? <p className="muted">No steps or activity yet today. Connect Oura, then tap Sync now.</p>
        : <>
          <p data-testid="activity-steps">
            <strong>{data.steps.toLocaleString('en-US')}</strong> steps · goal {data.step_goal.toLocaleString('en-US')}
            {stepsDone ? ' · earned +' + data.steps_xp + ' XP' : ''}
          </p>
          <p className="muted" data-testid="activity-move">
            {data.active_minutes ?? 0} active min (goal {data.active_minutes_goal})
            {data.workout_count ? ' · ' + data.workout_count + ' workout' + (data.workout_count === 1 ? '' : 's') + ', ' + (data.workout_minutes ?? 0) + ' min' : ''}
            {moveDone ? ' · earned +' + data.move_xp + ' XP' : ''}
          </p>
          {(data.active_calories !== null || data.activity_score !== null) && (
            <p className="muted">
              {data.active_calories !== null ? data.active_calories + ' active cal' : ''}
              {data.active_calories !== null && data.activity_score !== null ? ' · ' : ''}
              {data.activity_score !== null ? 'activity score ' + data.activity_score : ''}
            </p>
          )}
          <p className="muted">From {data.sources.map((s) => SOURCE_LABEL[s] ?? s).join(' + ') || 'Apple Health'}. Each goal pays once a game day, whichever device reports first.</p>
        </>}
    </section>
  );
}
