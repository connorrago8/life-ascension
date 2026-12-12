import { CAT_FURNITURE, CAT_FURS, CAT_ITEMS, CAT_QUIPS, CAT_STAGES, CAT_TRAIT_LEVELS, type CatFurId, type CatItem, type CatStage } from './config.ts';

export type CatTraits = { stage: CatStage; quips: boolean; tiara: boolean; cape: boolean; galaxyGlow: boolean; title: string | null };

/** Highest stage reached. Below the unlock level the kitten stage is still returned for previews. */
export function stageFor(level: number): CatStage {
  let stage = CAT_STAGES[0];
  for (const s of CAT_STAGES) if (level >= s.level) stage = s;
  return stage;
}

export function traitsFor(level: number): CatTraits {
  const stage = stageFor(level);
  return {
    stage,
    quips: level >= CAT_TRAIT_LEVELS.quips,
    tiara: level >= CAT_TRAIT_LEVELS.tiara,
    cape: level >= CAT_TRAIT_LEVELS.cape,
    galaxyGlow: level >= CAT_TRAIT_LEVELS.galaxyGlow,
    title: stage.title,
  };
}

export function nextStage(level: number): CatStage | null {
  return CAT_STAGES.find((s) => s.level > level) ?? null;
}

export function furUnlocked(fur: string, level: number, furs: readonly { id: string; unlockLevel: number }[] = CAT_FURS): boolean {
  const row = furs.find((f) => f.id === fur);
  return Boolean(row && row.unlockLevel <= level);
}

export function isFur(value: unknown): value is CatFurId {
  return typeof value === 'string' && CAT_FURS.some((f) => f.id === value);
}

export function itemById(id: string): CatItem | undefined {
  return CAT_ITEMS.find((item) => item.id === id);
}

/** Toggle an owned item on, replacing whatever shares its slot; toggling a worn item takes it off. */
export function toggleWorn(worn: readonly string[], id: string): string[] {
  if (worn.includes(id)) return worn.filter((w) => w !== id);
  const slot = itemById(id)?.slot;
  return [...worn.filter((w) => itemById(w)?.slot !== slot), id];
}

export function canAfford(treats: number, price: number | null): boolean {
  return price != null && treats >= price;
}

/** Fixed daily rotation from the game day, so the same line shows all day. */
export function daySeed(gameDay: string): number {
  let h = 2166136261;
  for (const ch of gameDay) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

export function quipFor(gameDay: string, level: number): string | null {
  if (level < CAT_TRAIT_LEVELS.quips) return null;
  return CAT_QUIPS[daySeed(gameDay) % CAT_QUIPS.length];
}

export type CatMood = 'sleeping' | 'awake';
/** The cat never gets sad. Away means it napped. */
export function catMood(wasAway: boolean, woke: boolean): CatMood {
  return wasAway && !woke ? 'sleeping' : 'awake';
}

export function cleanCatName(raw: string, max = 24): string | null {
  const name = raw.trim();
  if (name.length < 1 || name.length > max || /[\u0000-\u001f<>]/.test(name)) return null;
  return name;
}

/** Furniture reached so far. Nothing past the current level is returned, so the UI cannot hint at it. */
export function furnitureFor(level: number) {
  return CAT_FURNITURE.filter((f) => level >= f.level);
}

/** Before the reveal level (and no cat yet) the cat must not appear anywhere. */
export function catRevealed(level: number, unlockLevel: number, hasCat: boolean): boolean {
  return hasCat || level >= unlockLevel;
}
