import type { DraftItem } from './types.ts';

export type FdcNutrient = { nutrientId?: number; nutrientName?: string; value?: number; amount?: number; nutrient?: { id?: number; name?: string } };
export type FdcPortion = {
  gramWeight?: number;
  amount?: number;
  modifier?: string;
  portionDescription?: string;
  measureUnit?: { name?: string };
};
export type FdcFood = { fdcId: number; description: string; foodNutrients?: FdcNutrient[]; foodPortions?: FdcPortion[] };

const ENERGY = [1008, 2047, 2048];
const PROTEIN = [1003];
const CARBS = [1005];
const FAT = [1004];
const FIBER = [1079];

/** Mass units only. Volume and household measures come from this food's portions. */
const MASS_GRAMS: Record<string, number> = {
  g: 1, gram: 1, grams: 1,
  kg: 1000,
  oz: 28.3495, ounce: 28.3495, ounces: 28.3495,
  lb: 453.592, lbs: 453.592, pound: 453.592, pounds: 453.592,
};

const UNCONVERTED = 'USDA record found. Amount not converted: no matching gram weight.';

export function clearFdcMatch(query: string, description: string): boolean {
  const skip = new Set(['with', 'and', 'the', 'from', 'food', 'raw', 'cooked']);
  const words = query.toLowerCase().split(/[^a-z0-9]+/).filter((word) => word.length > 2 && !skip.has(word));
  if (words.length === 0) return false;
  const desc = description.toLowerCase();
  const hits = words.filter((word) => desc.includes(word));
  return hits.length >= 1 && hits.length / words.length >= 0.5;
}

/**
 * Scale per-100 g USDA values by a mass unit or by this food's own portion
 * gram weight. A cup, tablespoon, or "large" with no matching foodPortions
 * entry stays unconverted.
 */
export function applyFdcFood(item: DraftItem, food: FdcFood): DraftItem | null {
  if (!clearFdcMatch(item.name, food.description)) return null;
  const per100 = {
    calories: nutrient(food, ENERGY),
    proteinG: nutrient(food, PROTEIN),
    carbsG: nutrient(food, CARBS),
    fatG: nutrient(food, FAT),
    fiberG: nutrient(food, FIBER),
  };
  if (per100.calories === null || per100.proteinG === null || per100.carbsG === null || per100.fatG === null) return null;
  const grams = gramsFor(item, food.foodPortions ?? []);
  if (grams === null) {
    return {
      ...item,
      source: item.source === 'usda_fdc' ? 'generic' : item.source,
      fdcId: null,
      fdcDescription: null,
      assumption: joinAssumption(item.assumption, UNCONVERTED),
    };
  }
  const factor = grams / 100;
  return {
    ...item,
    calories: round1(per100.calories * factor),
    proteinG: round1(per100.proteinG * factor),
    carbsG: round1(per100.carbsG * factor),
    fatG: round1(per100.fatG * factor),
    fiberG: per100.fiberG === null ? item.fiberG : round1(per100.fiberG * factor),
    source: 'usda_fdc',
    fdcId: food.fdcId,
    fdcDescription: food.description.slice(0, 180),
    assumption: item.assumption,
  };
}

export async function searchFdc(query: string, apiKey: string, fetchImpl: typeof fetch, signal?: AbortSignal): Promise<FdcFood | null> {
  const url = new URL('https://api.nal.usda.gov/fdc/v1/foods/search');
  url.searchParams.set('api_key', apiKey);
  url.searchParams.set('query', query);
  url.searchParams.set('pageSize', '3');
  url.searchParams.set('dataType', 'Foundation,SR Legacy');
  const response = await fetchImpl(url, { signal });
  if (!response.ok) return null;
  const body = await response.json() as { foods?: FdcFood[] };
  const hit = (body.foods ?? []).find((food) => food?.fdcId && clearFdcMatch(query, food.description ?? ''));
  if (!hit) return null;
  try {
    const detailUrl = new URL(`https://api.nal.usda.gov/fdc/v1/food/${hit.fdcId}`);
    detailUrl.searchParams.set('api_key', apiKey);
    const detail = await fetchImpl(detailUrl, { signal });
    if (!detail.ok) return hit;
    const full = await detail.json() as FdcFood;
    return { ...hit, ...full, fdcId: hit.fdcId, description: full.description || hit.description };
  } catch {
    return hit;
  }
}

function nutrient(food: FdcFood, ids: number[]): number | null {
  for (const row of food.foodNutrients ?? []) {
    const id = row.nutrientId ?? row.nutrient?.id;
    if (id === undefined || !ids.includes(id)) continue;
    const amount = row.value ?? row.amount;
    if (typeof amount === 'number' && Number.isFinite(amount)) return amount;
  }
  return null;
}

function gramsFor(item: DraftItem, portions: FdcPortion[]): number | null {
  const unit = item.unit.toLowerCase().trim();
  if (MASS_GRAMS[unit]) return item.quantity * MASS_GRAMS[unit];
  const perUnit = portionGramWeight(unit, portions);
  if (perUnit === null) return null;
  return item.quantity * perUnit;
}

function portionGramWeight(unit: string, portions: FdcPortion[]): number | null {
  const hit = portions.find((row) => {
    const label = `${row.modifier ?? ''} ${row.portionDescription ?? ''} ${row.measureUnit?.name ?? ''}`.toLowerCase();
    return label.includes(unit) && typeof row.gramWeight === 'number' && row.gramWeight > 0;
  });
  if (!hit?.gramWeight) return null;
  const basis = typeof hit.amount === 'number' && hit.amount > 0 ? hit.amount : 1;
  return hit.gramWeight / basis;
}

function joinAssumption(current: string | null, next: string): string {
  return [current, next].filter(Boolean).join(' ');
}

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}
