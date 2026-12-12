import type { SupabaseClient } from '@supabase/supabase-js';
import { cleanActivityDays, type ActivityDay, type ActivityIngestResult, type ActivitySource } from './days';

/**
 * Sends one source's days to public.ingest_activity_days. The database decides XP: each kind pays once
 * per game day across all sources, never negative, and only inside the connector mode gate.
 */
export async function ingestActivityDays(db: SupabaseClient, source: ActivitySource, days: ActivityDay[]): Promise<ActivityIngestResult> {
  const clean = cleanActivityDays(days);
  if (!clean.length) return { ok: true, stored: 0, credited: 0, xp_awarded: 0 };
  const { data, error } = await db.rpc('ingest_activity_days', { p_source: source, p_days: clean });
  if (error) { console.error('activity ingest failed', error.code ?? 'unknown'); return { ok: false, error: 'import_failed' }; }
  return data as ActivityIngestResult;
}
