import { formatSleep, formatSteps, formatWellnessDate } from '../wellness';

/** Columns read from public.oura_sleep_days (RLS: your own rows only). */
export const OURA_SLEEP_COLUMNS = 'game_day,total_sleep_seconds,sleep_score';

export type ConnectorId = 'oura' | 'apple_health';

export type WellnessSource = {
  connector: ConnectorId;
  label: string;
  state: 'ok' | 'pending' | 'error';
  /** ISO time of the last good sync, or null. */
  lastSyncedAt: string | null;
  error: string | null;
};

export type WellnessReading = {
  date: string;
  sleepHours: number | null;
  steps: number | null;
  /** Where the sleep number came from. */
  from: ConnectorId | null;
};

export type WellnessStatus =
  | { connected: false }
  | { connected: true; sources: WellnessSource[]; reading: WellnessReading | null };

const LABEL: Record<ConnectorId, string> = { oura: 'Oura', apple_health: 'Apple Health' };
const DATE = /^\d{4}-\d{2}-\d{2}$/;

const ERROR_COPY: Record<string, string> = {
  not_configured: 'Not set up on this server yet.',
  sign_in_required: 'Reconnect needed.',
  source_failed: 'The app could not be reached.',
  rate_limited: 'Too many requests. Try again later.',
  import_failed: 'Could not save the data.',
  connector_disabled: 'Sync is turned off for this account.',
};

export function errorCopy(code: string | null): string {
  return (code && ERROR_COPY[code]) || 'Sync failed.';
}

function num(value: unknown): number | null {
  const n = typeof value === 'string' && value.trim() !== '' ? Number(value) : value;
  return typeof n === 'number' && Number.isFinite(n) && n >= 0 ? n : null;
}

function isConnector(value: unknown): value is ConnectorId {
  return value === 'oura' || value === 'apple_health';
}

/** Health connectors from public.connector_sync_overview(). Money connectors are not wellness. */
export function wellnessSources(overview: unknown): WellnessSource[] {
  if (!Array.isArray(overview)) return [];
  const sources: WellnessSource[] = [];
  for (const entry of overview) {
    if (!entry || typeof entry !== 'object') continue;
    const row = entry as Record<string, unknown>;
    if (!isConnector(row.connector) || row.connected !== true) continue;
    const state = row.status === 'error' ? 'error' : row.status === 'ok' ? 'ok' : 'pending';
    sources.push({
      connector: row.connector,
      label: LABEL[row.connector],
      state,
      lastSyncedAt: typeof row.last_synced_at === 'string' ? row.last_synced_at : null,
      error: typeof row.error === 'string' ? row.error : null,
    });
  }
  return sources;
}

/** Latest sleep from Oura (public.oura_sleep_days), as a reading with no step count. */
function ouraReading(rows: unknown): WellnessReading | null {
  const list = Array.isArray(rows) ? rows : [];
  let latest: WellnessReading | null = null;
  for (const entry of list) {
    if (!entry || typeof entry !== 'object') continue;
    const row = entry as Record<string, unknown>;
    const date = typeof row.game_day === 'string' && DATE.test(row.game_day) ? row.game_day : null;
    const seconds = num(row.total_sleep_seconds);
    if (!date || seconds == null) continue;
    if (!latest || date > latest.date) latest = { date, sleepHours: seconds / 3600, steps: null, from: 'oura' };
  }
  return latest;
}

/** Latest Apple Health Shortcut reading (public.wellness_readings). */
function appleReading(rows: unknown): WellnessReading | null {
  const list = Array.isArray(rows) ? rows : [];
  let latest: WellnessReading | null = null;
  for (const entry of list) {
    if (!entry || typeof entry !== 'object') continue;
    const row = entry as Record<string, unknown>;
    const date = typeof row.reading_date === 'string' && DATE.test(row.reading_date) ? row.reading_date : null;
    const sleepHours = num(row.sleep_hours);
    const steps = num(row.steps);
    if (!date || (sleepHours == null && steps == null)) continue;
    if (!latest || date > latest.date) latest = { date, sleepHours, steps, from: 'apple_health' };
  }
  return latest;
}

/**
 * The Wellness card is "connected" when ANY health source is: an Oura or Apple Health row in
 * connector_sync_overview, or an Apple Health Shortcut reading. (The card used to look only at
 * wellness_readings, which Oura never writes, so an Oura-only account read "Not connected yet".)
 * The newest sleep night wins. When Oura and Apple Health report the same night, Oura's sleep is shown
 * with the Apple Health step count.
 */
export function wellnessStatus(input: { overview: unknown; wellnessRows: unknown; ouraRows: unknown }): WellnessStatus {
  const sources = wellnessSources(input.overview);
  const apple = appleReading(input.wellnessRows);
  const oura = ouraReading(input.ouraRows);
  if (apple && !sources.some((source) => source.connector === 'apple_health')) {
    sources.push({ connector: 'apple_health', label: LABEL.apple_health, state: 'ok', lastSyncedAt: null, error: null });
  }
  if (sources.length === 0) return { connected: false };
  let reading: WellnessReading | null = apple ?? oura;
  if (apple && oura && oura.date > apple.date) reading = oura;
  else if (apple && oura && oura.date === apple.date) reading = { ...oura, steps: apple.steps };
  return { connected: true, sources, reading };
}

/** "Oura · synced Dec 11, 8:15 PM CT". Never shows a time for a source that has not synced. */
export function formatSyncedAt(iso: string | null): string | null {
  if (!iso) return null;
  const date = new Date(iso);
  if (!Number.isFinite(date.getTime())) return null;
  return new Intl.DateTimeFormat('en-US', { timeZone: 'America/Chicago', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }).format(date) + ' CT';
}

export function sourceLine(source: WellnessSource): string {
  if (source.state === 'error') return `${source.label} · ${errorCopy(source.error)}`;
  const when = formatSyncedAt(source.lastSyncedAt);
  if (source.state === 'pending' || !when) return `${source.label} · waiting for the first sync`;
  return `${source.label} · synced ${when}`;
}

export function readingSummary(reading: WellnessReading): { sleep: string | null; steps: string | null; date: string } {
  return {
    sleep: reading.sleepHours != null ? formatSleep(reading.sleepHours) : null,
    steps: reading.steps != null ? formatSteps(reading.steps) : null,
    date: formatWellnessDate(reading.date),
  };
}
