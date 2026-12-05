import {
  LIGHTS_OUT_DEADLINE,
  LIGHTS_OUT_NIGHT_START,
  NUTRITION_MAX_GRAMS,
  NUTRITION_MAX_KCAL,
} from './config.ts';
import { shiftDate } from './dates.ts';
import { healthGameDay, healthNightAllowed } from './lightsOut.ts';
import { GAME_DAY_START_MINUTES, QUEST_TIME_ZONE, localParts } from '../questStreak.ts';

export const APPLE_HEALTH_SOURCE = 'apple_health';
export const LIGHTS_OUT_RECEIPT = 'Auto from Apple Health';
export const HEALTH_INGEST_HOURLY_LIMIT = 30;
export const HEALTH_INGEST_MAX_BODY_BYTES = 16_384;
export const HEALTH_INGEST_MAX_SAMPLES = 64;
export const HEALTH_INGEST_MAX_BOUND_PAIRS = 200;
const MAX_SLEEP_MS = 20 * 60 * 60 * 1000;
const SOURCE_NAME_PATTERN = /^[A-Za-z0-9][A-Za-z0-9 .()+&-]{0,39}$/;
const ISO_OFFSET = /^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2})(?::(\d{2})(?:\.(\d{1,3}))?)?(Z|[+-]\d{2}:\d{2})$/;
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const INVISIBLE = /[\s\u200B-\u200D\uFEFF\u00A0]/g;
const UNICODE_DASH = /[\u2010-\u2015\u2212]/g;

/** Shortcut text fields can carry a newline, NBSP, zero-width mark, or a unicode dash. */
export function cleanIngestText(value: string): string {
  return value.replace(INVISIBLE, '').replace(UNICODE_DASH, '-');
}

export function normalizeRequestId(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const cleaned = cleanIngestText(value).toLowerCase();
  return UUID_PATTERN.test(cleaned) ? cleaned : null;
}

function rotateRight(value: number, bits: number): number {
  return (value >>> bits) | (value << (32 - bits));
}

/** SHA-256 hex. Kept local so the quest board can import this file without Node crypto. */
function sha256Hex(message: string): string {
  const k = [
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
  ];
  const bytes = new TextEncoder().encode(message);
  const padded = new Uint8Array(((bytes.length + 9 + 63) >> 6) << 6);
  padded.set(bytes);
  padded[bytes.length] = 0x80;
  const view = new DataView(padded.buffer);
  view.setUint32(padded.length - 4, bytes.length * 8, false);
  let h0 = 0x6a09e667, h1 = 0xbb67ae85, h2 = 0x3c6ef372, h3 = 0xa54ff53a;
  let h4 = 0x510e527f, h5 = 0x9b05688c, h6 = 0x1f83d9ab, h7 = 0x5be0cd19;
  const words = new Uint32Array(64);
  for (let offset = 0; offset < padded.length; offset += 64) {
    for (let index = 0; index < 16; index += 1) words[index] = view.getUint32(offset + index * 4, false);
    for (let index = 16; index < 64; index += 1) {
      const s0 = rotateRight(words[index - 15], 7) ^ rotateRight(words[index - 15], 18) ^ (words[index - 15] >>> 3);
      const s1 = rotateRight(words[index - 2], 17) ^ rotateRight(words[index - 2], 19) ^ (words[index - 2] >>> 10);
      words[index] = (words[index - 16] + s0 + words[index - 7] + s1) >>> 0;
    }
    let a = h0, b = h1, c = h2, d = h3, e = h4, f = h5, g = h6, h = h7;
    for (let index = 0; index < 64; index += 1) {
      const s1 = rotateRight(e, 6) ^ rotateRight(e, 11) ^ rotateRight(e, 25);
      const ch = (e & f) ^ (~e & g);
      const temp1 = (h + s1 + ch + k[index] + words[index]) >>> 0;
      const s0 = rotateRight(a, 2) ^ rotateRight(a, 13) ^ rotateRight(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (s0 + maj) >>> 0;
      h = g; g = f; f = e; e = (d + temp1) >>> 0; d = c; c = b; b = a; a = (temp1 + temp2) >>> 0;
    }
    h0 = (h0 + a) >>> 0; h1 = (h1 + b) >>> 0; h2 = (h2 + c) >>> 0; h3 = (h3 + d) >>> 0;
    h4 = (h4 + e) >>> 0; h5 = (h5 + f) >>> 0; h6 = (h6 + g) >>> 0; h7 = (h7 + h) >>> 0;
  }
  return [h0, h1, h2, h3, h4, h5, h6, h7].map((word) => word.toString(16).padStart(8, '0')).join('');
}

/** Stable id when the shortcut omitted a UUID. Same bounds retry to the same id. */
export function derivedRequestId(parts: readonly string[]): string {
  const chars = sha256Hex(parts.join('|')).slice(0, 32).split('');
  chars[12] = '5';
  chars[16] = ((Number.parseInt(chars[16], 16) & 0x3) | 0x8).toString(16);
  const raw = chars.join('');
  return `${raw.slice(0, 8)}-${raw.slice(8, 12)}-${raw.slice(12, 16)}-${raw.slice(16, 20)}-${raw.slice(20)}`;
}
const IGNORED_STAGE = /^(in[\s_-]?bed|awake|hkcategoryvaluesleepanalysisinbed|hkcategoryvaluesleepanalysisawake)$/i;
const TOKEN_PATTERN = /^la_sleep_[A-Za-z0-9_-]{43}$/;

export function lightsOutReceipt(sourceName: string | null | undefined): string {
  if (!sourceName) return LIGHTS_OUT_RECEIPT;
  return `${LIGHTS_OUT_RECEIPT} (${sourceName})`;
}

export function isIngestToken(token: string): boolean {
  return TOKEN_PATTERN.test(token);
}

/** Wall-clock time on a Chicago calendar date, including across DST. */
export function chicagoWallTime(date: string, hour: number, minute: number): Date {
  const utcGuess = Date.UTC(Number(date.slice(0, 4)), Number(date.slice(5, 7)) - 1, Number(date.slice(8, 10)), hour, minute, 0);
  const local = localParts(new Date(utcGuess), QUEST_TIME_ZONE);
  const got = Date.UTC(
    Number(local.date.slice(0, 4)),
    Number(local.date.slice(5, 7)) - 1,
    Number(local.date.slice(8, 10)),
    Math.floor(local.minutes / 60),
    local.minutes % 60,
  );
  const desired = Date.UTC(Number(date.slice(0, 4)), Number(date.slice(5, 7)) - 1, Number(date.slice(8, 10)), hour, minute, 0);
  return new Date(utcGuess - (got - desired));
}

function clock(value: string): { hour: number; minute: number } {
  const [hour, minute] = value.split(':').map(Number);
  return { hour, minute };
}

/** Game day for nutrition and sleep. Same 5:00 AM America/Chicago boundary as quests. */
export function nutritionGameDay(instant: Date): string {
  return healthGameDay(instant, QUEST_TIME_ZONE);
}

export type SleepDecision = {
  gameDay: string;
  inNight: boolean;
  credit: boolean;
};

/**
 * The night runs from LIGHTS_OUT_NIGHT_START through the 5:00 AM game-day
 * boundary. Credit requires a start inside that night at or before
 * LIGHTS_OUT_DEADLINE. 5:00 AM is the next game day and is not a bedtime.
 */
export function sleepDecision(start: Date): SleepDecision {
  const gameDay = nutritionGameDay(start);
  const openClock = clock(LIGHTS_OUT_NIGHT_START);
  const deadlineClock = clock(LIGHTS_OUT_DEADLINE);
  const open = chicagoWallTime(gameDay, openClock.hour, openClock.minute);
  const deadline = chicagoWallTime(gameDay, deadlineClock.hour, deadlineClock.minute);
  const close = chicagoWallTime(shiftDate(gameDay, 1), Math.floor(GAME_DAY_START_MINUTES / 60), GAME_DAY_START_MINUTES % 60);
  const inNight = start.getTime() >= open.getTime() && start.getTime() < close.getTime();
  return { gameDay, inNight, credit: inNight && start.getTime() <= deadline.getTime() };
}

export function cleanSourceName(value: unknown): { ok: true; name: string | null } | { ok: false; error: string } {
  if (value === undefined || value === null || value === '') return { ok: true, name: null };
  if (typeof value !== 'string') return { ok: false, error: 'source_name must be text' };
  const name = value.trim().replace(/\s+/g, ' ');
  if (!SOURCE_NAME_PATTERN.test(name)) return { ok: false, error: 'source_name must be 1 to 40 letters, numbers, or simple punctuation' };
  return { ok: true, name };
}

export function isIgnoredSleepStage(value: unknown): boolean {
  if (typeof value !== 'string') return false;
  const label = value.trim();
  if (!label) return false;
  return IGNORED_STAGE.test(label);
}

function parseOffsetTimestamp(value: unknown, label: string): { ok: true; date: Date } | { ok: false; error: string } {
  if (typeof value !== 'string') {
    return { ok: false, error: `${label} must be an ISO-8601 time with a timezone offset` };
  }
  const cleaned = cleanIngestText(value);
  if (!ISO_OFFSET.test(cleaned)) {
    return { ok: false, error: `${label} must be an ISO-8601 time with a timezone offset` };
  }
  const date = new Date(cleaned);
  if (Number.isNaN(date.getTime())) return { ok: false, error: `${label} is not a real time` };
  return { ok: true, date };
}

function calendarDate(value: string): boolean {
  if (!DATE_PATTERN.test(value)) return false;
  const [year, month, day] = value.split('-').map(Number);
  const parsed = new Date(Date.UTC(year, month - 1, day));
  return parsed.getUTCFullYear() === year && parsed.getUTCMonth() === month - 1 && parsed.getUTCDate() === day;
}

export type SampleChoice = {
  start: Date;
  end: Date;
  gameDay: string;
  credit: boolean;
  inNight: boolean;
  sourceName: string | null;
};

type AsleepInterval = { start: Date; end: Date; sourceName: string | null; decision: SleepDecision };

/** Earliest start and latest end on the latest in-night game day. */
function chooseNight(asleep: readonly AsleepInterval[]): { ok: true; value: SampleChoice | null } | { ok: false; error: string } {
  const inNight = asleep.filter((sample) => sample.decision.inNight);
  if (inNight.length === 0) return { ok: true, value: null };
  const gameDay = inNight.map((sample) => sample.decision.gameDay).sort().at(-1) ?? inNight[0].decision.gameDay;
  const night = inNight.filter((sample) => sample.decision.gameDay === gameDay);
  const earliest = night.reduce((best, sample) => (sample.start.getTime() < best.start.getTime() ? sample : best));
  const end = night.reduce((latest, sample) => (sample.end.getTime() > latest ? sample.end.getTime() : latest), earliest.end.getTime());
  if (end - earliest.start.getTime() > MAX_SLEEP_MS) return { ok: false, error: 'Sleep interval is too long' };
  return {
    ok: true,
    value: {
      start: earliest.start,
      end: new Date(end),
      gameDay,
      credit: earliest.decision.credit,
      inNight: true,
      sourceName: earliest.sourceName,
    },
  };
}

/** Earliest asleep start on the latest night in the payload. In-bed and awake samples are dropped. */
export function chooseSleepSamples(samples: readonly Record<string, unknown>[]): { ok: true; value: SampleChoice | null } | { ok: false; error: string } {
  if (samples.length > HEALTH_INGEST_MAX_SAMPLES) return { ok: false, error: `Send at most ${HEALTH_INGEST_MAX_SAMPLES} sleep samples` };
  const asleep: AsleepInterval[] = [];
  for (const sample of samples) {
    const stage = sample.value ?? sample.stage ?? sample.label;
    if (isIgnoredSleepStage(stage)) continue;
    const start = parseOffsetTimestamp(sample.start, 'sample start');
    if (!start.ok) return start;
    const end = parseOffsetTimestamp(sample.end, 'sample end');
    if (!end.ok) return end;
    if (end.date.getTime() <= start.date.getTime()) return { ok: false, error: 'sample end must be after sample start' };
    const sourceName = cleanSourceName(sample.source_name);
    if (!sourceName.ok) return sourceName;
    asleep.push({ start: start.date, end: end.date, sourceName: sourceName.name, decision: sleepDecision(start.date) });
  }
  return chooseNight(asleep);
}

export type ResolvedSleep = SampleChoice;

function boundItems(value: unknown, label: string): { ok: true; items: string[] } | { ok: false; error: string } {
  if (typeof value !== 'string' && !Array.isArray(value)) {
    return { ok: false, error: `${label} must be an ISO-8601 time with a timezone offset` };
  }
  const pieces = Array.isArray(value) ? value : value.split(/\r?\n/);
  if (pieces.some((item) => typeof item !== 'string')) {
    return { ok: false, error: `${label} must be ISO-8601 times` };
  }
  const items = (pieces as string[]).map((item) => cleanIngestText(item)).filter((item) => item.length > 0);
  if (items.length === 0) return { ok: false, error: `${label} must be an ISO-8601 time with a timezone offset` };
  if (items.length > HEALTH_INGEST_MAX_BOUND_PAIRS) {
    return { ok: false, error: `Send at most ${HEALTH_INGEST_MAX_BOUND_PAIRS} sleep intervals` };
  }
  return { ok: true, items };
}

function sleepFromPairs(starts: readonly string[], ends: readonly string[]): { ok: true; value: ResolvedSleep | null } | { ok: false; error: string } {
  if (starts.length !== ends.length) return { ok: false, error: 'sleep_start and sleep_end must list the same number of times' };
  const asleep: AsleepInterval[] = [];
  for (let index = 0; index < starts.length; index += 1) {
    const start = parseOffsetTimestamp(starts[index], 'sleep_start');
    if (!start.ok) return start;
    const end = parseOffsetTimestamp(ends[index], 'sleep_end');
    if (!end.ok) return end;
    if (end.date.getTime() <= start.date.getTime()) return { ok: false, error: 'sleep_end must be after sleep_start' };
    asleep.push({ start: start.date, end: end.date, sourceName: null, decision: sleepDecision(start.date) });
  }
  return chooseNight(asleep);
}

function sleepFromBounds(startRaw: unknown, endRaw: unknown, sourceName: string | null): { ok: true; value: ResolvedSleep } | { ok: false; error: string } {
  const start = parseOffsetTimestamp(startRaw, 'sleep_start');
  if (!start.ok) return start;
  const end = parseOffsetTimestamp(endRaw, 'sleep_end');
  if (!end.ok) return end;
  if (end.date.getTime() <= start.date.getTime()) return { ok: false, error: 'sleep_end must be after sleep_start' };
  if (end.date.getTime() - start.date.getTime() > MAX_SLEEP_MS) return { ok: false, error: 'Sleep interval is too long' };
  const decision = sleepDecision(start.date);
  return {
    ok: true,
    value: { start: start.date, end: end.date, gameDay: decision.gameDay, credit: decision.credit, inNight: decision.inNight, sourceName },
  };
}

export type NutritionBasis = 'diary_date' | 'game_window';
export type NutritionReadStatus = 'complete' | 'partial' | 'failed';

/** Shadow import. Fiber and water are accepted by the parser and then discarded. */
export type NutritionInput = {
  gameDay: string;
  observedAt: Date;
  requestId: string;
  basis: NutritionBasis;
  readStatus: NutritionReadStatus;
  energyKcal: number | null;
  proteinG: number | null;
  carbsG: number | null;
  fatG: number | null;
};

export type StoredNutrition = {
  gameDay: string;
  observedAt: string;
  basis: NutritionBasis;
  readStatus: NutritionReadStatus;
  energyKcal: number | null;
  proteinG: number | null;
  carbsG: number | null;
  fatG: number | null;
  requestId: string;
};

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

function nutrient(value: unknown, label: string, max: number): { ok: true; value: number | null } | { ok: false; error: string } {
  if (value === undefined || value === null) return { ok: true, value: null };
  if (typeof value !== 'number' || !Number.isFinite(value)) return { ok: false, error: `${label} must be a finite number of ${label.endsWith('kcal') ? 'kcal' : 'grams'}` };
  if (value < 0 || value > max) return { ok: false, error: `${label} must be from 0 to ${max}` };
  return { ok: true, value: round2(value) };
}

export function parseNutrition(body: unknown): { ok: true; value: NutritionInput } | { ok: false; error: string } {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return { ok: false, error: 'Body must be a JSON object' };
  const record = body as Record<string, unknown>;
  if (record.schema_version !== 1) return { ok: false, error: 'schema_version must be 1' };
  if (record.timezone !== 'America/Chicago') return { ok: false, error: 'timezone must be America/Chicago' };
  if (record.basis !== 'diary_date' && record.basis !== 'game_window') return { ok: false, error: 'basis must be diary_date or game_window' };
  if (record.source !== 'cronometer') return { ok: false, error: 'source must be cronometer' };
  if (record.read_status !== 'complete' && record.read_status !== 'partial' && record.read_status !== 'failed') {
    return { ok: false, error: 'read_status must be complete, partial, or failed' };
  }
  if (typeof record.game_date !== 'string' || !calendarDate(cleanIngestText(record.game_date))) return { ok: false, error: 'game_date must be YYYY-MM-DD' };
  const observed = parseOffsetTimestamp(record.observed_at, 'observed_at');
  if (!observed.ok) return observed;
  const requestId = normalizeRequestId(record.request_id)
    ?? derivedRequestId([record.source, cleanIngestText(record.game_date), observed.date.toISOString()]);

  const energyField = record.energy_kcal !== undefined ? record.energy_kcal : record.dietary_energy_kcal;
  if (record.energy_kcal !== undefined && record.dietary_energy_kcal !== undefined && record.energy_kcal !== record.dietary_energy_kcal) {
    return { ok: false, error: 'energy_kcal and dietary_energy_kcal disagree' };
  }
  const failed = record.read_status === 'failed';
  const energy = failed ? { ok: true as const, value: null } : nutrient(energyField, 'energy_kcal', NUTRITION_MAX_KCAL);
  if (!energy.ok) return energy;
  const protein = failed ? { ok: true as const, value: null } : nutrient(record.protein_g, 'protein_g', NUTRITION_MAX_GRAMS);
  if (!protein.ok) return protein;
  const carbs = failed ? { ok: true as const, value: null } : nutrient(record.carbs_g, 'carbs_g', NUTRITION_MAX_GRAMS);
  if (!carbs.ok) return carbs;
  const fat = failed ? { ok: true as const, value: null } : nutrient(record.fat_g, 'fat_g', NUTRITION_MAX_GRAMS);
  if (!fat.ok) return fat;

  return {
    ok: true,
    value: {
      gameDay: cleanIngestText(record.game_date),
      observedAt: observed.date,
      requestId,
      basis: record.basis,
      readStatus: record.read_status,
      energyKcal: energy.value,
      proteinG: protein.value,
      carbsG: carbs.value,
      fatG: fat.value,
    },
  };
}

export type HealthIngestBody = {
  requestId: string;
  sleep: ResolvedSleep | null;
  /** True when the body included a sleep interval or samples, even if none counted. */
  sleepAttempted: boolean;
};

function boundsFromSamples(samples: readonly Record<string, unknown>[]): { start: Date; end: Date } | null {
  let start: Date | null = null;
  let end: Date | null = null;
  for (const sample of samples) {
    const parsedStart = parseOffsetTimestamp(sample.start, 'sample start');
    const parsedEnd = parseOffsetTimestamp(sample.end, 'sample end');
    if (!parsedStart.ok || !parsedEnd.ok) continue;
    if (!start || parsedStart.date.getTime() < start.getTime()) start = parsedStart.date;
    if (!end || parsedEnd.date.getTime() > end.getTime()) end = parsedEnd.date;
  }
  return start && end ? { start, end } : null;
}

export function parseHealthIngest(body: unknown, _now: Date): { ok: true; value: HealthIngestBody } | { ok: false; error: string } {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return { ok: false, error: 'Body must be a JSON object' };
  const record = body as Record<string, unknown>;
  if (record.source !== undefined && record.source !== APPLE_HEALTH_SOURCE) {
    return { ok: false, error: 'source must be apple_health' };
  }

  let sleep: ResolvedSleep | null = null;
  const samples = record.samples;
  const hasSamples = Array.isArray(samples) && samples.length > 0;
  const hasBounds = record.sleep_start !== undefined || record.sleep_end !== undefined;
  if (Array.isArray(samples) && samples.length > 0) {
    if (!samples.every((sample) => sample && typeof sample === 'object' && !Array.isArray(sample))) {
      return { ok: false, error: 'samples must be objects' };
    }
    const chosen = chooseSleepSamples(samples as Record<string, unknown>[]);
    if (!chosen.ok) return chosen;
    // Samples are authoritative. In-bed and awake rows do not fall back to sleep_start.
    sleep = chosen.value;
  } else if (hasBounds) {
    const starts = boundItems(record.sleep_start, 'sleep_start');
    if (!starts.ok) return starts;
    const ends = boundItems(record.sleep_end, 'sleep_end');
    if (!ends.ok) return ends;
    if (starts.items.length !== ends.items.length) {
      return { ok: false, error: 'sleep_start and sleep_end must list the same number of times' };
    }
    if (starts.items.length === 1) {
      const parsed = sleepFromBounds(starts.items[0], ends.items[0], null);
      if (!parsed.ok) return parsed;
      sleep = parsed.value;
    } else {
      const parsed = sleepFromPairs(starts.items, ends.items);
      if (!parsed.ok) return parsed;
      sleep = parsed.value;
    }
  }
  const sleepAttempted = hasSamples || hasBounds;
  if (sleepAttempted && record.source !== APPLE_HEALTH_SOURCE) {
    return { ok: false, error: 'source must be apple_health' };
  }
  if (!sleepAttempted) return { ok: false, error: 'Send a sleep interval' };
  const resolved = sleep
    ? { start: sleep.start, end: sleep.end }
    : hasSamples
      ? boundsFromSamples(samples as Record<string, unknown>[])
      : null;
  const requestId = normalizeRequestId(record.request_id)
    ?? (resolved
      ? derivedRequestId([
        typeof record.source === 'string' ? record.source : APPLE_HEALTH_SOURCE,
        resolved.start.toISOString(),
        resolved.end.toISOString(),
      ])
      : null);
  if (!requestId) return { ok: false, error: 'Send a sleep interval' };
  return { ok: true, value: { requestId, sleep, sleepAttempted } };
}

export function ingestWindowAllows(gameDay: string, today: string): boolean {
  return healthNightAllowed(gameDay, today);
}

export type SleepRow = { gameDay: string; requestId: string; xp: number; credited: boolean; sourceName: string | null };
export type LightsOutRow = { gameDay: string; requestId: string; xp: number };

export function applyAutoSleep(
  sleepRows: readonly SleepRow[],
  lightsOut: readonly LightsOutRow[],
  sleep: ResolvedSleep,
  requestId: string,
  today: string,
  award: (rows: readonly LightsOutRow[], gameDay: string, requestId: string) => { rows: LightsOutRow[]; already: boolean; xpAwarded: number },
): { sleepRows: SleepRow[]; lightsOut: LightsOutRow[]; xpAwarded: number; already: boolean; status: 'ok' | 'rejected' } {
  if (!ingestWindowAllows(sleep.gameDay, today)) {
    return { sleepRows: [...sleepRows], lightsOut: [...lightsOut], xpAwarded: 0, already: false, status: 'rejected' };
  }
  if (sleepRows.some((row) => row.requestId === requestId)) {
    return { sleepRows: [...sleepRows], lightsOut: [...lightsOut], xpAwarded: 0, already: true, status: 'ok' };
  }
  if (!sleep.inNight) {
    return { sleepRows: [...sleepRows], lightsOut: [...lightsOut], xpAwarded: 0, already: false, status: 'ok' };
  }
  if (sleepRows.some((row) => row.gameDay === sleep.gameDay)) {
    return { sleepRows: [...sleepRows], lightsOut: [...lightsOut], xpAwarded: 0, already: true, status: 'ok' };
  }
  if (!sleep.credit) {
    return {
      sleepRows: [...sleepRows, { gameDay: sleep.gameDay, requestId, xp: 0, credited: false, sourceName: sleep.sourceName }],
      lightsOut: [...lightsOut],
      xpAwarded: 0,
      already: false,
      status: 'ok',
    };
  }
  const claimed = award(lightsOut, sleep.gameDay, requestId);
  const credited = !claimed.already;
  return {
    sleepRows: [...sleepRows, { gameDay: sleep.gameDay, requestId, xp: claimed.xpAwarded, credited, sourceName: sleep.sourceName }],
    lightsOut: claimed.rows,
    xpAwarded: claimed.xpAwarded,
    already: claimed.already,
    status: 'ok',
  };
}

function keep(incoming: number | null, previous: number | null, failed: boolean): number | null {
  if (failed || incoming === null) return previous;
  return incoming;
}

/** Newer observation wins. Null does not erase a stored number. Zero does. Failed reads store no totals. */
export function applyNutrition(
  days: ReadonlyMap<string, StoredNutrition>,
  requests: ReadonlySet<string>,
  input: NutritionInput,
  requestId: string,
  today: string,
): { days: Map<string, StoredNutrition>; requests: Set<string>; status: 'ok' | 'stale' | 'duplicate_request_id' | 'rejected'; xpAwarded: 0 } {
  if (requests.has(requestId)) {
    return { days: new Map(days), requests: new Set(requests), status: 'duplicate_request_id', xpAwarded: 0 };
  }
  if (!ingestWindowAllows(input.gameDay, today)) {
    return { days: new Map(days), requests: new Set(requests), status: 'rejected', xpAwarded: 0 };
  }
  const nextRequests = new Set(requests);
  nextRequests.add(requestId);
  const existing = days.get(input.gameDay);
  if (existing && input.observedAt.getTime() < Date.parse(existing.observedAt)) {
    return { days: new Map(days), requests: nextRequests, status: 'stale', xpAwarded: 0 };
  }
  const failed = input.readStatus === 'failed';
  const nextDays = new Map(days);
  nextDays.set(input.gameDay, {
    gameDay: input.gameDay,
    observedAt: input.observedAt.toISOString(),
    basis: input.basis,
    readStatus: input.readStatus,
    requestId,
    energyKcal: keep(input.energyKcal, existing?.energyKcal ?? null, failed),
    proteinG: keep(input.proteinG, existing?.proteinG ?? null, failed),
    carbsG: keep(input.carbsG, existing?.carbsG ?? null, failed),
    fatG: keep(input.fatG, existing?.fatG ?? null, failed),
  });
  return { days: nextDays, requests: nextRequests, status: 'ok', xpAwarded: 0 };
}
