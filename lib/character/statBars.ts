import { ATTRIBUTES } from '../attributes';
import { pointsForLevel } from '../crypt/delve/stats';

export type StatBar = {
  key: string;
  short: string;
  label: string;
  value: number;
  /** 0-100 fill for the bar. */
  percent: number;
};

export type StatBarModel = {
  bars: StatBar[];
  spent: number;
  total: number;
  unspent: number;
  /** True when no point has been spent yet. The stats are real zeros, not a loading error. */
  empty: boolean;
  /** The value a full bar stands for. */
  scaleMax: number;
};

const MIN_SCALE = 10;

function whole(value: unknown): number {
  const n = typeof value === 'number' ? value : typeof value === 'string' ? Number(value) : NaN;
  return Number.isFinite(n) ? Math.max(0, Math.floor(n)) : 0;
}

/**
 * The five stats are points the player spends in the Crypt (7 to start, +2 per level).
 * Nothing is derived from XP, so a hero who has never spent points truly has 0 in all five.
 */
export function statBarModel(row: Record<string, unknown> | null | undefined, level: number): StatBarModel {
  const values = ATTRIBUTES.map((attribute) => whole(row?.[attribute.key]));
  const highest = Math.max(0, ...values);
  const scaleMax = Math.max(MIN_SCALE, Math.ceil(highest / 5) * 5);
  const spent = values.reduce((sum, value) => sum + value, 0);
  const total = pointsForLevel(level);
  return {
    bars: ATTRIBUTES.map((attribute, index) => ({
      key: attribute.key,
      short: attribute.short,
      label: attribute.label,
      value: values[index],
      percent: Math.round((values[index] / scaleMax) * 100),
    })),
    spent,
    total,
    unspent: Math.max(0, total - spent),
    empty: spent === 0,
    scaleMax,
  };
}

/** Friendly line for the empty and the has-points-left states. Null when nothing is left to say. */
export function statHint(model: StatBarModel): string | null {
  if (model.unspent <= 0) return null;
  const points = `${model.unspent} stat point${model.unspent === 1 ? '' : 's'}`;
  return model.empty
    ? `No stat points spent yet. You have ${points} to spend.`
    : `${points} left to spend.`;
}
