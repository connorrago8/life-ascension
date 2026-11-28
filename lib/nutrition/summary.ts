import { shiftDate } from '../ascension/dates.ts';
import { weekStart } from '../questStreak.ts';
import type { DraftItem } from './types.ts';

export type NutrientLine = {
  /** Null when every contributing value was unknown. Unknowns are not added as zero. */
  calories: number | null;
  proteinG: number | null;
  carbsG: number | null;
  fatG: number | null;
  fiberG: number | null;
  fluidOz: number;
  incomplete: boolean;
};

export type DiaryRow = NutrientLine & {
  diaryDate: string;
  mealLabel: string;
};

type Addend = {
  calories: number | null;
  proteinG: number | null;
  carbsG: number | null;
  fatG: number | null;
  fiberG: number | null;
  fluidOz: number | null;
  incomplete?: boolean;
};

export function sumLines(rows: readonly Addend[]): NutrientLine {
  let calories: number | null = null;
  let proteinG: number | null = null;
  let carbsG: number | null = null;
  let fatG: number | null = null;
  let fiberG: number | null = null;
  let fluidOz = 0;
  let incomplete = false;
  for (const row of rows) {
    if (row.incomplete || row.calories === null || row.proteinG === null || row.carbsG === null || row.fatG === null) incomplete = true;
    calories = addKnown(calories, row.calories);
    proteinG = addKnown(proteinG, row.proteinG);
    carbsG = addKnown(carbsG, row.carbsG);
    fatG = addKnown(fatG, row.fatG);
    fiberG = addKnown(fiberG, row.fiberG);
    fluidOz = round1(fluidOz + (row.fluidOz ?? 0));
  }
  return { calories, proteinG, carbsG, fatG, fiberG, fluidOz, incomplete };
}

export function itemsToLine(items: readonly Pick<DraftItem, 'calories' | 'proteinG' | 'carbsG' | 'fatG' | 'fiberG' | 'fluidOz'>[]): NutrientLine {
  return sumLines(items.map((item) => ({
    calories: item.calories,
    proteinG: item.proteinG,
    carbsG: item.carbsG,
    fatG: item.fatG,
    fiberG: item.fiberG,
    fluidOz: item.fluidOz,
  })));
}

export function overview(rows: readonly DiaryRow[]): { meals: number; proteinG: number | null; fluidOz: number; incomplete: boolean } {
  const line = sumLines(rows);
  return { meals: rows.length, proteinG: line.proteinG, fluidOz: line.fluidOz, incomplete: line.incomplete || rows.some((row) => row.incomplete) };
}

export type HistoryRollup = {
  days: { diaryDate: string; meals: number; proteinG: number | null; fluidOz: number; calories: number | null }[];
  week: NutrientLine & { meals: number };
  month: NutrientLine & { meals: number };
};

export function rollupHistory(rows: readonly DiaryRow[], today: string): HistoryRollup {
  const weekBegin = weekStart(today);
  const month = today.slice(0, 7);
  const byDay = new Map<string, DiaryRow[]>();
  for (const row of rows) {
    const list = byDay.get(row.diaryDate) ?? [];
    list.push(row);
    byDay.set(row.diaryDate, list);
  }
  const days = [...byDay.entries()]
    .sort((a, b) => b[0].localeCompare(a[0]))
    .map(([diaryDate, group]) => {
      const line = sumLines(group);
      return { diaryDate, meals: group.length, proteinG: line.proteinG, fluidOz: line.fluidOz, calories: line.calories };
    });
  const weekRows = rows.filter((row) => row.diaryDate >= weekBegin && row.diaryDate <= shiftDate(weekBegin, 6));
  const monthRows = rows.filter((row) => row.diaryDate.startsWith(month));
  return {
    days,
    week: { meals: weekRows.length, ...sumLines(weekRows) },
    month: { meals: monthRows.length, ...sumLines(monthRows) },
  };
}

function addKnown(sum: number | null, value: number | null): number | null {
  if (value === null) return sum;
  return round1((sum ?? 0) + value);
}

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}
