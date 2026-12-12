'use client';
import { supabase } from '../../lib/supabase';
import type { DailyGameId } from '../../lib/izzyCompanion/config';

export type DailyStatus = { gameDay: string; streak: number; played: DailyGameId[]; xpToday: number; awarded?: number; already?: boolean };

function parse(data: unknown): DailyStatus | null {
  if (!data || typeof data !== 'object') return null;
  const row = data as Record<string, unknown>;
  if (typeof row.gameDay !== 'string') return null;
  return {
    gameDay: row.gameDay,
    streak: Number(row.streak) || 0,
    played: Array.isArray(row.played) ? (row.played as DailyGameId[]) : [],
    xpToday: Number(row.xpToday) || 0,
    awarded: typeof row.awarded === 'number' ? row.awarded : undefined,
    already: typeof row.already === 'boolean' ? row.already : undefined,
  };
}

export async function loadDailyStatus(): Promise<DailyStatus | null> {
  const { data, error } = await supabase().rpc('companion_daily_status');
  return error ? null : parse(data);
}

export async function recordDailyPlay(game: DailyGameId, detail: Record<string, unknown> = {}): Promise<{ status: DailyStatus | null; error: string | null }> {
  const { data, error } = await supabase().rpc('companion_daily_play', { p_game: game, p_detail: detail });
  if (error) return { status: null, error: error.message.includes('Wordle') ? error.message : "That didn't save. Try again." };
  return { status: parse(data), error: null };
}
