// Oura daily_activity + workout mapping. Pure helpers, no imports at runtime.
// daily_activity (steps, active_calories, score, medium/high activity time) is under the "daily" scope.
// workout needs the separate "workout" scope; without it the endpoint answers 403 and workouts stay unknown.
import type { ActivityDay } from '../activity/days';

type Row = Record<string, unknown>;
const DAY = /^\d{4}-\d{2}-\d{2}$/;

function whole(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? Math.round(value) : null;
}

/**
 * Builds one ActivityDay per Oura day. workouts === null means "not available" (scope missing or the call
 * failed), which leaves workout fields null instead of claiming zero workouts.
 */
export function mergeOuraActivity(daily: unknown[], workouts: unknown[] | null): ActivityDay[] {
  const byDay = new Map<string, ActivityDay>();
  const blank = (day: string): ActivityDay => ({
    day, steps: null, active_calories: null, activity_score: null, active_minutes: null,
    workout_count: workouts === null ? null : 0, workout_minutes: workouts === null ? null : 0,
  });
  for (const raw of daily) {
    const row = raw as Row | null;
    if (!row || typeof row.day !== 'string' || !DAY.test(row.day)) continue;
    const entry = byDay.get(row.day) ?? blank(row.day);
    entry.steps = whole(row.steps);
    entry.active_calories = whole(row.active_calories);
    entry.activity_score = Number.isInteger(row.score) && (row.score as number) >= 0 && (row.score as number) <= 100 ? (row.score as number) : null;
    const medium = whole(row.medium_activity_time);
    const high = whole(row.high_activity_time);
    entry.active_minutes = medium === null && high === null ? null : Math.round(((medium ?? 0) + (high ?? 0)) / 60);
    byDay.set(row.day, entry);
  }
  for (const raw of workouts ?? []) {
    const row = raw as Row | null;
    if (!row || typeof row.day !== 'string' || !DAY.test(row.day)) continue;
    const start = typeof row.start_datetime === 'string' ? Date.parse(row.start_datetime) : NaN;
    const end = typeof row.end_datetime === 'string' ? Date.parse(row.end_datetime) : NaN;
    if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start || end - start > 24 * 3600_000) continue;
    const entry = byDay.get(row.day) ?? blank(row.day);
    entry.workout_count = (entry.workout_count ?? 0) + 1;
    entry.workout_minutes = Math.min(1440, (entry.workout_minutes ?? 0) + Math.round((end - start) / 60_000));
    byDay.set(row.day, entry);
  }
  return [...byDay.values()].sort((a, b) => (a.day < b.day ? -1 : 1)).slice(-31);
}

/** Synthetic TEST data. Yesterday: 6,200 steps (under goal) + a 30-minute workout. Today: 9,420 steps, 35 active minutes. */
export function syntheticActivityResponses(today: string, yesterday: string): { daily: unknown[]; workouts: unknown[] } {
  return {
    daily: [
      { id: 'synthetic-act-y', day: yesterday, steps: 6200, active_calories: 280, score: 71, medium_activity_time: 900, high_activity_time: 0 },
      { id: 'synthetic-act-t', day: today, steps: 9420, active_calories: 410, score: 78, medium_activity_time: 1500, high_activity_time: 600 },
    ],
    workouts: [
      { id: 'synthetic-wo-1', day: yesterday, activity: 'walking', start_datetime: yesterday + 'T18:00:00-06:00', end_datetime: yesterday + 'T18:30:00-06:00', intensity: 'moderate', source: 'manual' },
    ],
  };
}
