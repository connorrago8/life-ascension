/**
 * Player-facing wardrobe categories, derived from each piece's wear slot and
 * grant kind. Seasonal (event) pieces and Izzy's "From her days" activity
 * pieces get their own tabs; everything else is grouped by where it is worn.
 */
export type WardrobeCategoryId =
  | 'outfits'
  | 'hair'
  | 'headwear'
  | 'accessories'
  | 'tattoos'
  | 'cloaks-auras'
  | 'days'
  | 'seasonal';

export type CategoryItem = {
  id: string;
  slot?: string | null;
  wearSlot?: string | null;
  grantKind?: string | null;
  owned?: boolean;
};

export const WARDROBE_CATEGORY_ORDER: readonly { id: WardrobeCategoryId; label: string }[] = [
  { id: 'outfits', label: 'Outfits' },
  { id: 'hair', label: 'Hair' },
  { id: 'headwear', label: 'Headwear' },
  { id: 'accessories', label: 'Accessories' },
  { id: 'tattoos', label: 'Tattoos' },
  { id: 'cloaks-auras', label: 'Cloaks & auras' },
  { id: 'days', label: 'From her days' },
  { id: 'seasonal', label: 'Seasonal' },
];

const WEAR_SLOT_CATEGORY: Record<string, WardrobeCategoryId> = {
  torso: 'outfits',
  legs: 'outfits',
  outerwear: 'outfits',
  feet: 'outfits',
  hair: 'hair',
  headwear: 'headwear',
  accessory: 'accessories',
  neckwear: 'accessories',
  utility: 'accessories',
  hands: 'accessories',
  face_jewelry: 'accessories',
  eyes: 'accessories',
  held: 'accessories',
  body_tattoo: 'tattoos',
  back: 'cloaks-auras',
  armor: 'cloaks-auras',
  aura: 'cloaks-auras',
  companion_effect: 'cloaks-auras',
};

const LEGACY_SLOT_CATEGORY: Record<string, WardrobeCategoryId> = {
  top: 'outfits',
  bottom: 'outfits',
  jacket: 'outfits',
  boots: 'outfits',
  hair: 'hair',
  head: 'headwear',
  accessory: 'accessories',
  scarf: 'accessories',
  hip: 'accessories',
  gloves: 'accessories',
  hands: 'accessories',
  face: 'accessories',
  tattoo: 'tattoos',
  back: 'cloaks-auras',
  aura: 'cloaks-auras',
  companion: 'cloaks-auras',
};

export function isSeasonalItem(item: CategoryItem): boolean {
  return item.grantKind === 'event' || item.id.startsWith('evt-');
}

export function wardrobeCategoryOf(item: CategoryItem): WardrobeCategoryId {
  if (isSeasonalItem(item)) return 'seasonal';
  if (item.grantKind === 'activity') return 'days';
  return WEAR_SLOT_CATEGORY[item.wearSlot ?? ''] ?? LEGACY_SLOT_CATEGORY[item.slot ?? ''] ?? 'accessories';
}

export type CategoryTab = { id: WardrobeCategoryId; label: string; unlocked: number; total: number };

/** Only categories that have at least one visible item. Counts are unlocked/total. */
export function wardrobeCategoryTabs(items: readonly CategoryItem[]): CategoryTab[] {
  const counts = new Map<WardrobeCategoryId, { unlocked: number; total: number }>();
  for (const item of items) {
    const id = wardrobeCategoryOf(item);
    const row = counts.get(id) ?? { unlocked: 0, total: 0 };
    row.total += 1;
    if (item.owned) row.unlocked += 1;
    counts.set(id, row);
  }
  return WARDROBE_CATEGORY_ORDER
    .filter((category) => (counts.get(category.id)?.total ?? 0) > 0)
    .map((category) => ({ ...category, ...counts.get(category.id)! }));
}

/** Default tab: the first category that still has a locked piece (what comes next); else the first tab. */
export function defaultWardrobeCategory(tabs: readonly CategoryTab[]): WardrobeCategoryId | null {
  const next = tabs.find((tab) => tab.unlocked < tab.total) ?? tabs[0];
  return next?.id ?? null;
}
