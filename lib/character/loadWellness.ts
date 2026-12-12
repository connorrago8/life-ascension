import type { WellnessStatus } from './wellnessStatus';
import { OURA_SLEEP_COLUMNS, wellnessStatus } from './wellnessStatus';
import { WELLNESS_READING_COLUMNS } from '../wellness';

/** The slice of the browser Supabase client this loader needs. */
type Reader = {
  rpc: (fn: 'connector_sync_overview') => PromiseLike<{ data: unknown; error: unknown }>;
  from: (table: 'wellness_readings' | 'oura_sleep_days') => {
    select: (columns: string) => {
      order: (column: string, options: { ascending: boolean }) => { limit: (count: number) => PromiseLike<{ data: unknown; error: unknown }> };
    };
  };
};

/**
 * Wellness status for the signed-in user from every health source: connector_sync_overview()
 * (Oura and Apple Health, owner only), the Oura sleep nights, and the Apple Health Shortcut readings.
 * Returns null when nothing could be read, so the card says "unavailable" instead of a false
 * "Not connected yet". All reads are owner-scoped by RLS or the RPC; no token table is touched.
 */
export async function loadWellness(client: Reader): Promise<WellnessStatus | null> {
  const [overview, readings, oura] = await Promise.all([
    client.rpc('connector_sync_overview'),
    client.from('wellness_readings').select(WELLNESS_READING_COLUMNS).order('reading_date', { ascending: false }).limit(1),
    client.from('oura_sleep_days').select(OURA_SLEEP_COLUMNS).order('game_day', { ascending: false }).limit(1),
  ]);
  if (overview.error && readings.error && oura.error) return null;
  return wellnessStatus({
    overview: overview.error ? null : overview.data,
    wellnessRows: readings.error ? null : readings.data,
    ouraRows: oura.error ? null : oura.data,
  });
}
