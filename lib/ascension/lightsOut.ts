import { gameDayParts, QUEST_TIME_ZONE } from '../questStreak.ts';
import {
  LIGHTS_OUT_BASE_XP,
  LIGHTS_OUT_LOOKBACK_DAYS,
  LIGHTS_OUT_STREAK_BONUS_MAX_XP,
  LIGHTS_OUT_STREAK_BONUS_XP,
  LIGHTS_OUT_WEEK_GOAL,
  LIGHTS_OUT_WEEK_NIGHTS,
} from './config.ts';
import { shiftDate } from './dates.ts';

export function lightsOutXp(priorConsecutiveNights: number): number {
  const prior = Math.max(0, Math.floor(priorConsecutiveNights));
  const bonus = Math.min(LIGHTS_OUT_STREAK_BONUS_XP * prior, LIGHTS_OUT_STREAK_BONUS_MAX_XP);
  return LIGHTS_OUT_BASE_XP + bonus;
}

/**
 * Consecutive credited nights before `gameDay`. The night itself is excluded.
 * A night in `missed` is a real miss (sleep was observed and did not qualify)
 * and stops the run. A night in neither set is unknown: it is skipped, so the
 * streak stays. Existing awarded rows are not rewritten; only a new claim uses this.
 */
export function priorLightsOutStreak(
  recorded: readonly string[],
  gameDay: string,
  missed: readonly string[] = [],
): number {
  const hits = new Set(recorded.filter((day) => day < gameDay));
  const misses = new Set(missed);
  let earliest: string | null = null;
  for (const day of hits) if (earliest === null || day < earliest) earliest = day;
  let prior = 0;
  for (let day = shiftDate(gameDay, -1), steps = 0; steps < 400; steps += 1, day = shiftDate(day, -1)) {
    if (hits.has(day)) { prior += 1; continue; }
    if (misses.has(day)) break;
    if (earliest === null || day <= earliest) break;
  }
  return prior;
}

export function healthGameDay(instant: Date, timeZone: string = QUEST_TIME_ZONE): string {
  return gameDayParts(instant, timeZone).date;
}

/** Current game day and the previous two. Health only; not Izzy's 30-day window. */
export function healthRecordWindow(gameDay: string): string[] {
  return Array.from({ length: LIGHTS_OUT_LOOKBACK_DAYS + 1 }, (_, index) => shiftDate(gameDay, -index));
}

export function healthNightAllowed(gameDay: string, today: string): boolean {
  return healthRecordWindow(today).includes(gameDay);
}

export function rollingLightsOutCount(recorded: readonly string[], today: string): number {
  const start = shiftDate(today, -(LIGHTS_OUT_WEEK_NIGHTS - 1));
  return new Set(recorded.filter((day) => day >= start && day <= today)).size;
}

export function lightsOutWeekLabel(count: number): string {
  return `${count} of ${LIGHTS_OUT_WEEK_NIGHTS} nights · Goal ${LIGHTS_OUT_WEEK_GOAL}`;
}

export type LightsOutClaim = { gameDay: string; requestId: string; xp: number };

/**
 * Same-night and same-request claims pay once. A second caller that already
 * sees the winning row gets no XP. The database unique keys are what make two
 * simultaneous inserts resolve the same way.
 */
export function claimLightsOut(
  rows: readonly LightsOutClaim[],
  gameDay: string,
  requestId: string,
  missed: readonly string[] = [],
): { rows: LightsOutClaim[]; already: boolean; xpAwarded: number } {
  const existing = rows.find((row) => row.gameDay === gameDay || row.requestId === requestId);
  if (existing) return { rows: [...rows], already: true, xpAwarded: 0 };
  const xp = lightsOutXp(priorLightsOutStreak(rows.map((row) => row.gameDay), gameDay, missed));
  return { rows: [...rows, { gameDay, requestId, xp }], already: false, xpAwarded: xp };
}

/**
 * One-tap manual add from a no-data prompt. Same window and same once-only
 * claim as Record lights out. A repeat request id or a night already claimed
 * pays 0. A night outside the current game day and the previous two is refused.
 */
export function manualLightsOutFromPrompt(
  rows: readonly LightsOutClaim[],
  gameDay: string,
  today: string,
  requestId: string,
  missed: readonly string[] = [],
): { ok: boolean; rows: LightsOutClaim[]; already: boolean; xpAwarded: number; reason?: string } {
  if (!healthNightAllowed(gameDay, today)) {
    return { ok: false, rows: [...rows], already: false, xpAwarded: 0, reason: 'Choose an eligible lights-out night' };
  }
  const claim = claimLightsOut(rows, gameDay, requestId, missed);
  return { ok: true, ...claim };
}
