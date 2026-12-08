/** Text labels and frame styles. Rarity never changes unlocks or progression. */

export type Rarity = 'common' | 'rare' | 'epic' | 'legendary';

export const RARITY_LABEL: Record<Rarity, string> = {
  common: 'Common',
  rare: 'Rare',
  epic: 'Epic',
  legendary: 'Legendary',
};

export function rarityForLevel(level: number, grantKind: 'level' | 'activity' | 'event' = 'level'): Rarity {
  if (grantKind === 'activity') return 'rare';
  if (level <= 10) return 'common';
  if (level <= 24) return 'rare';
  if (level <= 40) return 'epic';
  return 'legendary';
}

export const RARITY_FRAME: Record<Rarity, string> = {
  common: 'rarity-common',
  rare: 'rarity-rare',
  epic: 'rarity-epic',
  legendary: 'rarity-legendary',
};
