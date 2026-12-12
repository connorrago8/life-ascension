// Source-generic activity days (steps, active minutes, workouts). Pure helpers, no app imports,
// so node --test can load this file directly. Oura, WHOOP and Apple Health all produce ActivityDay rows
// and hand them to public.ingest_activity_days; SQL owns the XP rules (once per game day and kind).

export const ACTIVITY_SOURCES = ['oura', 'whoop', 'apple_health'] as const;
export type ActivitySource = (typeof ACTIVITY_SOURCES)[number];

/** Default step goal. The live value is private.activity_config.step_goal (tunable without a deploy). */
export const DEFAULT_STEP_GOAL = 8000;

/** One source's numbers for one calendar/game day. null = the source did not report it. */
export type ActivityDay = {
  day: string;
  steps: number | null;
  active_calories: number | null;
  activity_score: number | null;
  active_minutes: number | null;
  workout_count: number | null;
  workout_minutes: number | null;
};

export type ActivityIngestResult = {
  ok: boolean; error?: string; stored?: number; credited?: number; xp_awarded?: number;
};

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const LIMITS: Record<Exclude<keyof ActivityDay, 'day'>, number> = {
  steps: 200000, active_calories: 20000, activity_score: 100, active_minutes: 1440, workout_count: 50, workout_minutes: 1440,
};

function bounded(value: unknown, max: number): number | null {
  if (typeof value !== 'number' || !Number.isFinite(value)) return null;
  const n = Math.round(value);
  return n >= 0 && n <= max ? n : null;
}

/** Keeps only well-formed days with in-range whole numbers. Never throws, never returns more than 31 rows. */
export function cleanActivityDays(rows: unknown): ActivityDay[] {
  if (!Array.isArray(rows)) return [];
  const out: ActivityDay[] = [];
  for (const row of rows) {
    if (!row || typeof row !== 'object') continue;
    const r = row as Record<string, unknown>;
    if (typeof r.day !== 'string' || !DAY.test(r.day)) continue;
    const day: ActivityDay = {
      day: r.day,
      steps: bounded(r.steps, LIMITS.steps),
      active_calories: bounded(r.active_calories, LIMITS.active_calories),
      activity_score: bounded(r.activity_score, LIMITS.activity_score),
      active_minutes: bounded(r.active_minutes, LIMITS.active_minutes),
      workout_count: bounded(r.workout_count, LIMITS.workout_count),
      workout_minutes: bounded(r.workout_minutes, LIMITS.workout_minutes),
    };
    if (day.steps === null && day.active_calories === null && day.activity_score === null
        && day.active_minutes === null && day.workout_count === null && day.workout_minutes === null) continue;
    out.push(day);
  }
  return out.slice(-31);
}
