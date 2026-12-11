import { SEASON_EVENTS } from './seasonEvents.ts';

/** Canonical wear slots. Legacy catalog `slot` values stay as they are. */

export type LayerRole = 'item' | 'full_outfit';

export type WearMeta = {
  wearSlot: string;
  layerRole: LayerRole;
  legacySlot: string;
  unlockLevel: number;
};

export const WEAR_SLOTS = [
  { wearSlot: 'aura', label: 'Aura', maxWorn: 1, layerIndex: 0 },
  { wearSlot: 'back', label: 'Back', maxWorn: 1, layerIndex: 2 },
  { wearSlot: 'body_tattoo', label: 'Body tattoo', maxWorn: 5, layerIndex: 5 },
  { wearSlot: 'legs', label: 'Legs', maxWorn: 1, layerIndex: 6 },
  { wearSlot: 'feet', label: 'Feet', maxWorn: 1, layerIndex: 7 },
  { wearSlot: 'torso', label: 'Torso', maxWorn: 1, layerIndex: 8 },
  { wearSlot: 'outerwear', label: 'Outerwear', maxWorn: 1, layerIndex: 9 },
  { wearSlot: 'neckwear', label: 'Neckwear', maxWorn: 1, layerIndex: 9 },
  { wearSlot: 'armor', label: 'Armor', maxWorn: 1, layerIndex: 10 },
  { wearSlot: 'utility', label: 'Utility', maxWorn: 1, layerIndex: 10 },
  { wearSlot: 'hands', label: 'Hands', maxWorn: 1, layerIndex: 11 },
  { wearSlot: 'accessory', label: 'Accessory', maxWorn: 1, layerIndex: 11 },
  { wearSlot: 'face_jewelry', label: 'Face jewelry', maxWorn: 1, layerIndex: 12 },
  { wearSlot: 'eyes', label: 'Eyes', maxWorn: 1, layerIndex: 12 },
  { wearSlot: 'hair', label: 'Hair', maxWorn: 1, layerIndex: 13 },
  { wearSlot: 'headwear', label: 'Headwear', maxWorn: 1, layerIndex: 14 },
  { wearSlot: 'held', label: 'Held', maxWorn: 1, layerIndex: 15 },
  { wearSlot: 'companion_effect', label: 'Companion', maxWorn: 1, layerIndex: 16 },
] as const;

export const WEAR_SLOT_MAX: Record<string, number> = Object.fromEntries(
  WEAR_SLOTS.map((slot) => [slot.wearSlot, slot.maxWorn]),
);

export const WEAR_SLOT_LABEL: Record<string, string> = Object.fromEntries(
  WEAR_SLOTS.map((slot) => [slot.wearSlot, slot.label]),
);

export const WEAR_SLOT_LAYER: Record<string, number> = Object.fromEntries(
  WEAR_SLOTS.map((slot) => [slot.wearSlot, slot.layerIndex]),
);

const LEVEL_WEAR: Record<number, { wearSlot: string; layerRole: LayerRole }> = {
  2: { wearSlot: 'hands', layerRole: 'item' },
  4: { wearSlot: 'face_jewelry', layerRole: 'item' },
  6: { wearSlot: 'legs', layerRole: 'item' },
  8: { wearSlot: 'torso', layerRole: 'item' },
  10: { wearSlot: 'outerwear', layerRole: 'item' },
  12: { wearSlot: 'body_tattoo', layerRole: 'item' },
  14: { wearSlot: 'feet', layerRole: 'item' },
  16: { wearSlot: 'headwear', layerRole: 'item' },
  18: { wearSlot: 'hair', layerRole: 'item' },
  20: { wearSlot: 'body_tattoo', layerRole: 'item' },
  22: { wearSlot: 'utility', layerRole: 'item' },
  24: { wearSlot: 'eyes', layerRole: 'item' },
  26: { wearSlot: 'outerwear', layerRole: 'item' },
  28: { wearSlot: 'body_tattoo', layerRole: 'item' },
  30: { wearSlot: 'headwear', layerRole: 'item' },
  32: { wearSlot: 'held', layerRole: 'item' },
  34: { wearSlot: 'torso', layerRole: 'item' },
  36: { wearSlot: 'body_tattoo', layerRole: 'item' },
  38: { wearSlot: 'back', layerRole: 'item' },
  40: { wearSlot: 'companion_effect', layerRole: 'item' },
  42: { wearSlot: 'armor', layerRole: 'item' },
  44: { wearSlot: 'body_tattoo', layerRole: 'item' },
  46: { wearSlot: 'hair', layerRole: 'item' },
  48: { wearSlot: 'aura', layerRole: 'item' },
  50: { wearSlot: 'torso', layerRole: 'full_outfit' },
};

const IZZY: readonly { id: string; legacySlot: string; unlockLevel: number; grantKind: 'level' | 'activity' }[] = [
  { id: 'fingerless-gloves', legacySlot: 'gloves', unlockLevel: 2, grantKind: 'level' },
  { id: 'nose-ring', legacySlot: 'face', unlockLevel: 4, grantKind: 'level' },
  { id: 'cargo-pants', legacySlot: 'bottom', unlockLevel: 6, grantKind: 'level' },
  { id: 'crop-top', legacySlot: 'top', unlockLevel: 8, grantKind: 'level' },
  { id: 'leather-jacket', legacySlot: 'jacket', unlockLevel: 10, grantKind: 'level' },
  { id: 'wrist-tattoo', legacySlot: 'tattoo', unlockLevel: 12, grantKind: 'level' },
  { id: 'combat-boots', legacySlot: 'boots', unlockLevel: 14, grantKind: 'level' },
  { id: 'silver-circlet', legacySlot: 'head', unlockLevel: 16, grantKind: 'level' },
  { id: 'neon-hair-streak', legacySlot: 'hair', unlockLevel: 18, grantKind: 'level' },
  { id: 'arm-sleeve-tattoo', legacySlot: 'tattoo', unlockLevel: 20, grantKind: 'level' },
  { id: 'utility-belt', legacySlot: 'hip', unlockLevel: 22, grantKind: 'level' },
  { id: 'cyber-visor', legacySlot: 'face', unlockLevel: 24, grantKind: 'level' },
  { id: 'trench-coat', legacySlot: 'jacket', unlockLevel: 26, grantKind: 'level' },
  { id: 'neck-tattoo', legacySlot: 'tattoo', unlockLevel: 28, grantKind: 'level' },
  { id: 'nightcat-headset', legacySlot: 'head', unlockLevel: 30, grantKind: 'level' },
  { id: 'rune-lantern', legacySlot: 'back', unlockLevel: 32, grantKind: 'level' },
  { id: 'armored-corset', legacySlot: 'top', unlockLevel: 34, grantKind: 'level' },
  { id: 'hand-tattoos', legacySlot: 'tattoo', unlockLevel: 36, grantKind: 'level' },
  { id: 'hooded-cloak', legacySlot: 'jacket', unlockLevel: 38, grantKind: 'level' },
  { id: 'rune-drone', legacySlot: 'companion', unlockLevel: 40, grantKind: 'level' },
  { id: 'shoulder-pauldron', legacySlot: 'back', unlockLevel: 42, grantKind: 'level' },
  { id: 'back-tattoo', legacySlot: 'tattoo', unlockLevel: 44, grantKind: 'level' },
  { id: 'silver-neon-hair', legacySlot: 'hair', unlockLevel: 46, grantKind: 'level' },
  { id: 'neon-aura', legacySlot: 'aura', unlockLevel: 48, grantKind: 'level' },
  { id: 'obsidian-gown', legacySlot: 'top', unlockLevel: 50, grantKind: 'level' },
  { id: 'neon-yoga-wrap', legacySlot: 'accessory', unlockLevel: 1, grantKind: 'activity' },
  { id: 'rune-cleaning-drone', legacySlot: 'companion', unlockLevel: 1, grantKind: 'activity' },
];

const CONNOR: readonly { id: string; legacySlot: string; unlockLevel: number }[] = [
  { id: 'shadow-hood', legacySlot: 'hands', unlockLevel: 2 },
  { id: 'leather-bracers', legacySlot: 'face', unlockLevel: 4 },
  { id: 'dark-tunic', legacySlot: 'bottom', unlockLevel: 6 },
  { id: 'road-boots', legacySlot: 'top', unlockLevel: 8 },
  { id: 'pathfinder-cloak', legacySlot: 'jacket', unlockLevel: 10 },
  { id: 'rune-belt', legacySlot: 'tattoo', unlockLevel: 12 },
  { id: 'iron-pauldrons', legacySlot: 'boots', unlockLevel: 14 },
  { id: 'scarred-gloves', legacySlot: 'head', unlockLevel: 16 },
  { id: 'traveler-pants', legacySlot: 'hair', unlockLevel: 18 },
  { id: 'ember-circlet', legacySlot: 'tattoo', unlockLevel: 20 },
  { id: 'void-gauntlets', legacySlot: 'hip', unlockLevel: 22 },
  { id: 'storm-cape', legacySlot: 'face', unlockLevel: 24 },
  { id: 'obsidian-vest', legacySlot: 'jacket', unlockLevel: 26 },
  { id: 'neon-edge-bracers', legacySlot: 'tattoo', unlockLevel: 28 },
  { id: 'warden-boots', legacySlot: 'head', unlockLevel: 30 },
  { id: 'arcane-shoulders', legacySlot: 'back', unlockLevel: 32 },
  { id: 'silver-mask', legacySlot: 'top', unlockLevel: 34 },
  { id: 'longcoat', legacySlot: 'tattoo', unlockLevel: 36 },
  { id: 'rune-lantern-pack', legacySlot: 'jacket', unlockLevel: 38 },
  { id: 'void-aura', legacySlot: 'companion', unlockLevel: 40 },
  { id: 'gold-filigree-armor', legacySlot: 'back', unlockLevel: 42 },
  { id: 'neon-trim-cloak', legacySlot: 'tattoo', unlockLevel: 44 },
  { id: 'cyber-visor', legacySlot: 'hair', unlockLevel: 46 },
  { id: 'obsidian-pauldrons', legacySlot: 'aura', unlockLevel: 48 },
  { id: 'legendary-coat', legacySlot: 'top', unlockLevel: 50 },
];

const ACTIVITY_WEAR: Record<string, string> = {
  'neon-yoga-wrap': 'accessory',
  'rune-cleaning-drone': 'companion_effect',
};

function metaFor(id: string, legacySlot: string, unlockLevel: number, grantKind: 'level' | 'activity'): WearMeta {
  if (grantKind === 'activity') {
    return { wearSlot: ACTIVITY_WEAR[id], layerRole: 'item', legacySlot, unlockLevel };
  }
  const level = LEVEL_WEAR[unlockLevel];
  return { wearSlot: level.wearSlot, layerRole: level.layerRole, legacySlot, unlockLevel };
}

/** Izzy and Connor catalogs both use `cyber-visor`, so the maps stay separate. */
export const WEAR_SLOT_BY_ID: {
  companion: Record<string, WearMeta>;
  adventurer: Record<string, WearMeta>;
} = {
  companion: {
    ...Object.fromEntries(IZZY.map((item) => [item.id, metaFor(item.id, item.legacySlot, item.unlockLevel, item.grantKind)])),
    ...Object.fromEntries(SEASON_EVENTS.map((event) => [event.id, { wearSlot: event.wearSlot, layerRole: 'item' as const, legacySlot: event.legacySlot, unlockLevel: 1 }])),
  },
  adventurer: {
    ...Object.fromEntries(CONNOR.map((item) => [item.id, metaFor(item.id, item.legacySlot, item.unlockLevel, 'level')])),
    ...Object.fromEntries(SEASON_EVENTS.map((event) => [event.id, { wearSlot: event.wearSlot, layerRole: 'item' as const, legacySlot: event.legacySlot, unlockLevel: 1 }])),
  },
};

/** Body-tattoo pairs whose strips overlap. Connor mirrors Izzy by unlock level. */
export const STACK_CONFLICTS: readonly { ownerKind: 'companion' | 'adventurer'; a: string; b: string }[] = [
  { ownerKind: 'companion', a: 'arm-sleeve-tattoo', b: 'back-tattoo' },
  { ownerKind: 'companion', a: 'arm-sleeve-tattoo', b: 'wrist-tattoo' },
  { ownerKind: 'companion', a: 'hand-tattoos', b: 'wrist-tattoo' },
  { ownerKind: 'adventurer', a: 'ember-circlet', b: 'neon-trim-cloak' },
  { ownerKind: 'adventurer', a: 'ember-circlet', b: 'rune-belt' },
  { ownerKind: 'adventurer', a: 'longcoat', b: 'rune-belt' },
];

export function piecesReplaced(
  id: string,
  wornIds: readonly string[],
  ownerKind: 'companion' | 'adventurer',
): string[] {
  const next = WEAR_SLOT_BY_ID[ownerKind === 'companion' ? 'companion' : 'adventurer'][id];
  if (!next) return [];
  const max = WEAR_SLOT_MAX[next.wearSlot] ?? 1;
  const catalog = WEAR_SLOT_BY_ID[ownerKind === 'companion' ? 'companion' : 'adventurer'];
  const replaced: string[] = [];
  for (const wornId of wornIds) {
    if (wornId === id) continue;
    const worn = catalog[wornId];
    if (!worn) continue;
    const sameSlot = max === 1 && worn.wearSlot === next.wearSlot;
    const overlap = STACK_CONFLICTS.some((row) => row.ownerKind === ownerKind && (
      (row.a === id && row.b === wornId) || (row.b === id && row.a === wornId)
    ));
    if (sameSlot || overlap) replaced.push(wornId);
  }
  return replaced;
}
