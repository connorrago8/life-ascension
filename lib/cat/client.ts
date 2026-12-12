/** Browser wrappers over the cat RPCs. Every rule lives in the database. */
import { supabase } from '../supabase.ts';
import type { CatGameId } from './config.ts';

export type CatView = {
  name: string | null; fur: string; worn: string[]; treats: number; treatsEarned: number;
  tagAlong: boolean; namedAt: string | null; wasAway: boolean;
};
export type CatCatalog = {
  games: { game: string; treats: number }[];
  furs: { fur: string; unlockLevel: number }[];
  items: { id: string; slot: string; source: string; price: number | null; streakDays: number | null }[];
};
export type CatState =
  | { eligible: false }
  | { eligible: true; level: number; xp: number; unlockLevel: number; gameDay: string; streak: number;
      cat: CatView | null; owned: string[]; playsToday: { game: string; treats: number; detail: unknown }[]; catalog: CatCatalog };

const num = (v: unknown, d = 0) => (typeof v === 'number' && Number.isFinite(v) ? v : typeof v === 'string' && /^\d+$/.test(v) ? Number(v) : d);
const arr = <T,>(v: unknown): T[] => (Array.isArray(v) ? (v as T[]) : []);

export function parseCatState(data: unknown): CatState | null {
  if (!data || typeof data !== 'object') return null;
  const d = data as Record<string, unknown>;
  if (d.eligible !== true) return { eligible: false };
  const c = d.cat as Record<string, unknown> | null;
  const catalog = (d.catalog ?? {}) as Record<string, unknown>;
  return {
    eligible: true,
    level: num(d.level, 1),
    xp: num(d.xp),
    unlockLevel: num(d.unlockLevel, 10),
    gameDay: typeof d.gameDay === 'string' ? d.gameDay : '',
    streak: num(d.streak),
    cat: c ? {
      name: typeof c.name === 'string' ? c.name : null,
      fur: typeof c.fur === 'string' ? c.fur : 'orange_tabby',
      worn: arr<string>(c.worn),
      treats: num(c.treats),
      treatsEarned: num(c.treatsEarned),
      tagAlong: c.tagAlong !== false,
      namedAt: typeof c.namedAt === 'string' ? c.namedAt : null,
      wasAway: c.wasAway === true,
    } : null,
    owned: arr<string>(d.owned),
    playsToday: arr(d.playsToday),
    catalog: { games: arr(catalog.games), furs: arr(catalog.furs), items: arr(catalog.items) },
  };
}

async function call<T>(fn: string, args?: Record<string, unknown>): Promise<{ data: T | null; error: string | null }> {
  const { data, error } = await supabase().rpc(fn, args);
  return { data: (data as T) ?? null, error: error ? error.message : null };
}

export async function loadCatState(touch = true) {
  const { data, error } = await call<unknown>('cat_state', { p_touch: touch });
  return { state: error ? null : parseCatState(data), error };
}
export const openCarrier = () => call<{ opened: boolean }>('cat_open_carrier');
export const setCatName = (name: string) => call<{ name: string }>('cat_set_name', { p_name: name });
export const setCatLook = (fur: string, worn: string[], tagAlong: boolean) => call('cat_set_look', { p_fur: fur, p_worn: worn, p_tag_along: tagAlong });
export const buyCatItem = (item: string) => call<{ bought: boolean; already: boolean; treats: number }>('cat_buy', { p_item: item });
export type PlayReceipt = { awarded: number; already: boolean; treats: number; streak: number; newItems: string[] };
export const recordCatPlay = (game: CatGameId, detail: Record<string, unknown>) => call<PlayReceipt>('cat_record_play', { p_game: game, p_detail: detail });
