import { shiftDate } from '../ascension/dates.ts';
import { LIGHTS_OUT_TITLE, LIGHTS_OUT_WEEK_NIGHTS } from '../ascension/config.ts';
import { HEALTH_FOLLOW_UP_UNLOCK, HEALTH_TEMPLATES, healthFollowUpsUnlocked, type TemplateState } from '../ascension/templates.ts';
import { weekStart } from '../questStreak.ts';
import { assignmentKey } from './keys.ts';
import { memoryFor } from './memory.ts';
import type { Assignment, BoardPresence, Evaluation, MemoryEntry, ProgressionStage, QuestPurpose, ReminderLevel, SpecialistRun } from './types.ts';

/**
 * Health specialist, first slice: the beginner habit is Lights Out by 11 PM
 * (Health v2). Lights Out XP is untouched (5 + streak bonus capped at +5, set
 * in lib/ascension). This module only decides what to assign, why, at which
 * stage, and how to adapt. It never changes XP and never penalises a miss.
 */

/** Finished game weeks in a row with the nightly goal, needed for each stage (all-time best, so a stage never regresses). */
export const HEALTH_STAGE_WEEKS = { building: 0, consistency: 2, independence: 4, mastery: 8, maintenance: 12 } as const;
/** A mastered habit re-opens when this many past weekly (Sunday) checks were all missed and fewer than HEALTH_REACTIVATE_BELOW of the last 7 nights are recorded. */
export const HEALTH_REACTIVATE_MISSED_CHECKS = 2;
export const HEALTH_REACTIVATE_BELOW = 4;
/** Last N game days (not counting today) all unrecorded counts as a setback. */
export const HEALTH_SETBACK_DAYS = 3;
export const HEALTH_MASTERED_KEY = 'lights_out_mastered';

function isoDow(day: string): number {
  const dow = new Date(`${day}T12:00:00Z`).getUTCDay();
  return dow === 0 ? 7 : dow;
}

/** The last `count` Sundays strictly before `day`, most recent first. */
function lastSundays(day: string, count: number): string[] {
  const out: string[] = [];
  let cursor = shiftDate(day, -1);
  while (out.length < count) {
    if (isoDow(cursor) === 7) out.push(cursor);
    cursor = shiftDate(cursor, -1);
  }
  return out;
}

function nightsInWeek(days: ReadonlySet<string>, monday: string): number {
  let count = 0;
  for (let offset = 0; offset < LIGHTS_OUT_WEEK_NIGHTS; offset += 1) if (days.has(shiftDate(monday, offset))) count += 1;
  return count;
}

/** Longest run of finished game weeks that each met the weekly goal. Today's week is not finished. */
export function longestMetWeekRun(recorded: readonly string[], today: string): number {
  if (recorded.length === 0) return 0;
  const days = new Set(recorded);
  const first = weekStart([...recorded].sort()[0]);
  const lastFinished = shiftDate(weekStart(today), -7);
  let best = 0;
  let run = 0;
  for (let monday = first; monday <= lastFinished; monday = shiftDate(monday, 7)) {
    if (nightsInWeek(days, monday) >= HEALTH_FOLLOW_UP_UNLOCK.nightsRequired) { run += 1; best = Math.max(best, run); } else run = 0;
  }
  return best;
}

export function stageFor(totalNights: number, bestRun: number): ProgressionStage {
  if (totalNights === 0) return 'awareness';
  if (bestRun >= HEALTH_STAGE_WEEKS.maintenance) return 'maintenance';
  if (bestRun >= HEALTH_STAGE_WEEKS.mastery) return 'mastery';
  if (bestRun >= HEALTH_STAGE_WEEKS.independence) return 'independence';
  if (bestRun >= HEALTH_STAGE_WEEKS.consistency) return 'consistency';
  return totalNights < 7 ? 'foundation' : 'building';
}

function reminderFor(stage: ProgressionStage): ReminderLevel {
  if (stage === 'awareness' || stage === 'foundation' || stage === 'building' || stage === 'consistency') return 'full';
  if (stage === 'independence') return 'light';
  return 'none';
}

export type HealthContext = {
  gameDay: string;
  /** Game days with a recorded Lights Out. Dates only, no notes. */
  recordedNights: readonly string[];
  memory?: readonly MemoryEntry[];
  /** Existing optional follow-up states (start/finish/skip). */
  followUps?: readonly TemplateState[];
  /** A verified sleep signal is connected (Apple Health). Adds the verified completion method. */
  sleepSignalConnected?: boolean;
};

export function evaluateHealth(ctx: HealthContext): Evaluation & { setback: boolean; rolling7: number } {
  const recorded = new Set(ctx.recordedNights.filter((day) => day <= ctx.gameDay));
  const rolling7 = [...recorded].filter((day) => day > shiftDate(ctx.gameDay, -LIGHTS_OUT_WEEK_NIGHTS)).length;
  const bestRun = longestMetWeekRun([...recorded], ctx.gameDay);
  const stage = stageFor(recorded.size, bestRun);
  const wasMastered = memoryFor(ctx.memory ?? [], 'health', HEALTH_MASTERED_KEY)?.epistemic === 'verified';
  const mastered = stage === 'mastery' || stage === 'maintenance';
  // A habit on the weekly check is not recorded nightly, so a quiet week is not a setback there.
  const setback = !mastered && recorded.size > 0
    && Array.from({ length: HEALTH_SETBACK_DAYS }, (_, i) => shiftDate(ctx.gameDay, -(i + 1))).every((day) => !recorded.has(day));
  const missedChecks = lastSundays(ctx.gameDay, HEALTH_REACTIVATE_MISSED_CHECKS).every((day) => !recorded.has(day));

  if (wasMastered && missedChecks && rolling7 < HEALTH_REACTIVATE_BELOW) {
    return { stage: 'building', reminder: 'full', presence: 'daily', suggestedSize: 'small', action: 'reactivate', setback, rolling7 };
  }
  const reminder = reminderFor(stage);
  const presence: BoardPresence = mastered ? 'weekly_check' : 'daily';
  if (setback) return { stage, reminder, presence, suggestedSize: 'small', action: 'simplify', setback, rolling7 };
  if (mastered) return { stage, reminder, presence, suggestedSize: 'normal', action: 'retire_from_daily', setback, rolling7 };
  if (reminder !== 'full') return { stage, reminder, presence, suggestedSize: 'normal', action: 'reduce_reminders', setback, rolling7 };
  return { stage, reminder, presence, suggestedSize: 'normal', action: 'keep', setback, rolling7 };
}

function lightsOutPurpose(evaluation: Evaluation, ctx: HealthContext): QuestPurpose {
  const whyCode = evaluation.action === 'simplify' || evaluation.action === 'reactivate' ? 'recovery_small_step'
    : evaluation.presence === 'weekly_check' ? 'weekly_rhythm' : 'building_habit';
  return {
    assignedByCode: 'health_director',
    supportsCode: 'sleep_base',
    whyCode,
    stage: evaluation.stage,
    completionMethods: ctx.sleepSignalConnected ? ['self_reported', 'verified'] : ['self_reported', 'manual'],
  };
}

/** The next optional food or movement quest that has not been started, skipped or finished. Never more than one. */
export function nextHealthFollowUp(states: readonly TemplateState[]): { id: string; title: string } | null {
  if (states.some((state) => state.status === 'in_progress')) return null;
  const used = new Set(states.map((state) => state.id));
  const next = HEALTH_TEMPLATES.find((template) => !used.has(template.id));
  return next ? { id: next.id, title: next.title } : null;
}

export function healthSpecialist(ctx: HealthContext): SpecialistRun {
  const base = evaluateHealth(ctx);
  const evaluation: Evaluation = { stage: base.stage, reminder: base.reminder, presence: base.presence, suggestedSize: base.suggestedSize, action: base.action };
  const assignments: Assignment[] = [];
  const sunday = isoDow(ctx.gameDay) === 7;

  const daily = evaluation.presence === 'daily';
  if (daily || sunday) {
    assignments.push({
      key: assignmentKey('health', 'health.lights_out.v1', ctx.gameDay),
      specialist: 'health',
      ruleId: 'health.lights_out.v1',
      gameDay: ctx.gameDay,
      title: LIGHTS_OUT_TITLE,
      domain: 'physical_health',
      tier: 'required',
      source: evaluation.presence === 'weekly_check' ? 'mastery' : 'recurring_routine',
      autoAssigned: true,
      purpose: lightsOutPurpose(evaluation, ctx),
    });
  }

  if (sunday && healthFollowUpsUnlocked(ctx.recordedNights, ctx.gameDay)) {
    const follow = nextHealthFollowUp(ctx.followUps ?? []);
    if (follow) {
      assignments.push({
        key: assignmentKey('health', 'health.sunday_followup.v1', ctx.gameDay),
        specialist: 'health',
        ruleId: 'health.sunday_followup.v1',
        gameDay: ctx.gameDay,
        title: follow.title,
        domain: 'physical_health',
        tier: 'suggestion',
        source: 'goal',
        autoAssigned: false,
        purpose: { assignedByCode: 'health_director', supportsCode: 'sleep_base', whyCode: 'follow_up', stage: evaluation.stage, completionMethods: ['self_reported', 'manual'] },
      });
    }
  }

  const memoryProposals: MemoryEntry[] = [];
  if (ctx.recordedNights.length > 0) {
    memoryProposals.push({
      key: 'recent_follow_through', specialist: 'health', kind: 'habit', epistemic: 'verified', confidence: 'high',
      body: `Recorded ${base.rolling7} of the last ${LIGHTS_OUT_WEEK_NIGHTS} nights.`,
    });
  }
  if (evaluation.action === 'simplify' || evaluation.action === 'reactivate') {
    memoryProposals.push({
      key: 'size_hint', specialist: 'health', kind: 'strategy', epistemic: 'interpretation', confidence: 'low',
      body: 'A smaller wind-down step may fit better right now. This is a guess, not a fact.',
    });
  }
  if (evaluation.stage === 'mastery' || evaluation.stage === 'maintenance') {
    memoryProposals.push({
      key: HEALTH_MASTERED_KEY, specialist: 'health', kind: 'habit', epistemic: 'verified', confidence: 'high',
      body: 'Bedtime held for many weeks in a row. It leaves the daily board and stays in your history.',
    });
  }
  return { specialist: 'health', gameDay: ctx.gameDay, assignments, evaluation, memoryProposals };
}
