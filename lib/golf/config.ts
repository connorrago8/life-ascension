/**
 * Golf mode tuning. Display and RPG thresholds live here; round XP itself is decided on the server
 * from private.golf_config (round_xp, detail_bonus_xp, max_paid_rounds_per_day) so it can't be gamed.
 * Everything is free. No XP is ever taken away. No betting games.
 */

export const GOLF_SEASON_GOAL_YEAR = 2027;

/** Fallback copy only; the live numbers come from the golf_xp_config() RPC. */
export const GOLF_XP_DEFAULTS = { round_xp: 10, detail_bonus_xp: 5, max_paid_rounds_per_day: 3 } as const;

/** Skill levels use the most recent rounds so they follow current form. */
export const GOLF_SKILL_WINDOW_ROUNDS = 20;
/** Minimum holes with the stat before a skill can rise above level 1. */
export const GOLF_SKILL_MIN_SAMPLE = 9;

export type GolfSkillKey = 'driving' | 'irons' | 'short_game' | 'putting';

/**
 * Level n is reached when the stat meets thresholds[n-2] (level 1 is the floor).
 * higherIsBetter=false means smaller numbers are better (putts per 18).
 */
export const GOLF_SKILLS: readonly {
  key: GolfSkillKey; name: string; stat: string; unit: string; higherIsBetter: boolean; thresholds: readonly number[];
}[] = [
  { key: 'driving', name: 'Driving', stat: 'Fairways hit', unit: '%', higherIsBetter: true, thresholds: [20, 30, 38, 45, 52, 58, 64, 70, 76] },
  { key: 'irons', name: 'Irons', stat: 'Greens in regulation', unit: '%', higherIsBetter: true, thresholds: [8, 15, 22, 30, 38, 46, 54, 62, 70] },
  { key: 'short_game', name: 'Short Game', stat: 'Scrambling (par or better after a missed green)', unit: '%', higherIsBetter: true, thresholds: [8, 15, 22, 30, 38, 45, 52, 60, 68] },
  { key: 'putting', name: 'Putting', stat: 'Putts per 18 holes', unit: '', higherIsBetter: false, thresholds: [40, 38, 36, 35, 34, 33, 32, 31, 30] },
] as const;

export const GOLF_SEASON_ROUNDS_GOAL = 25;
export const GOLF_SEASON_NEW_COURSES_GOAL = 5;
export const GOLF_BREAK_SCORES = [90, 85, 80] as const;

/**
 * Handicap-style ESTIMATE only, not an official GHIN / World Handicap System index.
 * How many of your lowest 18-hole differentials to average, by how many you have (most recent 20).
 * Adjustment is added to the average. Mirrors the shape of the WHS table, without net-double-bogey caps or PCC.
 */
export const GOLF_DIFFERENTIAL_TABLE: Record<number, { use: number; adjust: number }> = {
  3: { use: 1, adjust: -2 }, 4: { use: 1, adjust: -1 }, 5: { use: 1, adjust: 0 }, 6: { use: 2, adjust: -1 },
  7: { use: 2, adjust: 0 }, 8: { use: 2, adjust: 0 }, 9: { use: 3, adjust: 0 }, 10: { use: 3, adjust: 0 },
  11: { use: 3, adjust: 0 }, 12: { use: 4, adjust: 0 }, 13: { use: 4, adjust: 0 }, 14: { use: 4, adjust: 0 },
  15: { use: 5, adjust: 0 }, 16: { use: 5, adjust: 0 }, 17: { use: 6, adjust: 0 }, 18: { use: 6, adjust: 0 },
  19: { use: 7, adjust: 0 }, 20: { use: 8, adjust: 0 },
};
