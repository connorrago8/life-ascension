/**
 * Izzy's companion game: tunable values for her Home, daily games and reward ladder.
 * Everything here is earned, cosmetic, free and never random. No negative XP.
 * The server copy (companion_daily_play in supabase/migrations/20261211213000_companion_daily_games.sql)
 * is authoritative for game XP; tests/izzyCompanionHome.test.mjs keeps the two in step.
 * Connor and Izzy never share XP, levels, streaks or rewards: every value is per person.
 */

export type DailyGameId = 'checkin' | 'word' | 'memory' | 'number' | 'wordle';

export const DAILY_GAMES: readonly { id: Exclude<DailyGameId, 'checkin'>; label: string; xp: number; blurb: string; glyph: string }[] = [
  { id: 'word', label: 'Word of the day', xp: 3, blurb: 'Guess the 5-letter word in 6 tries.', glyph: '✎' },
  { id: 'memory', label: 'Memory match', xp: 2, blurb: 'Flip the cards and find all six pairs.', glyph: '◈' },
  { id: 'number', label: 'Number puzzle', xp: 2, blurb: 'Pick three tiles that add up to the target.', glyph: '✚' },
  { id: 'wordle', label: 'Wordle paste-in', xp: 3, blurb: 'Played the NYT Wordle? Paste your share grid.', glyph: '▦' },
];

export const IZZY_CONFIG = {
  /** Daily check-in: one tap on Home, once per game day (resets 5 AM Chicago). */
  checkinXp: 1,
  /** NYT Wordle puzzle #0 was 2021-06-19. Allow one day of slack for time zones. */
  wordleEpoch: '2021-06-19',
  wordleDaySlack: 1,
  /** The level whose reward stays a mystery in every preview. */
  mysteryLevel: 10,
} as const;

export function dailyGameXp(id: DailyGameId): number {
  if (id === 'checkin') return IZZY_CONFIG.checkinXp;
  return DAILY_GAMES.find((game) => game.id === id)?.xp ?? 0;
}

export const MAX_DAILY_GAME_XP = IZZY_CONFIG.checkinXp + DAILY_GAMES.reduce((sum, game) => sum + game.xp, 0);

export type RewardKind = 'title' | 'outfit' | 'color' | 'scene' | 'mystery';
export type LadderReward = { kind: RewardKind; label: string; detail: string };
export type LadderStep = { level: number; rewards: readonly LadderReward[] };

/**
 * Levels 1 to 10. Outfits match the wardrobe pass (lib/companionPass.ts, granted by the server);
 * colors and scenes are derived from her verified level and need no extra rows.
 */
export const REWARD_LADDER: readonly LadderStep[] = [
  { level: 1, rewards: [{ kind: 'title', label: 'The Unwritten', detail: 'Your first title.' }, { kind: 'scene', label: 'Moonlit Alley', detail: 'Your starting backdrop.' }] },
  { level: 2, rewards: [{ kind: 'outfit', label: 'Nightgrip Gloves', detail: 'Fingerless black gloves.' }] },
  { level: 3, rewards: [{ kind: 'color', label: 'Rose Glow', detail: 'A soft rose light behind you.' }] },
  { level: 4, rewards: [{ kind: 'outfit', label: 'Silver Thorn', detail: 'A delicate silver nose ring.' }] },
  { level: 5, rewards: [{ kind: 'title', label: 'Streetborn', detail: 'A new title under your name.' }, { kind: 'scene', label: 'Lantern Market', detail: 'Warm lanterns and string lights.' }] },
  { level: 6, rewards: [{ kind: 'outfit', label: 'Shadow Cargo', detail: 'Dark utility pants.' }] },
  { level: 7, rewards: [{ kind: 'color', label: 'Aurora Glow', detail: 'A shifting teal and violet light.' }] },
  { level: 8, rewards: [{ kind: 'outfit', label: 'Midnight Crop', detail: 'A fitted black top.' }, { kind: 'scene', label: 'Starfall Rooftop', detail: 'A rooftop under falling stars.' }] },
  { level: 9, rewards: [{ kind: 'color', label: 'Gold Dust', detail: 'Drifting gold sparkles.' }] },
  { level: 10, rewards: [{ kind: 'title', label: 'Night Rogue', detail: 'A new title under your name.' }, { kind: 'outfit', label: 'Rogue’s Leather', detail: 'A cropped leather jacket.' }, { kind: 'mystery', label: 'Mystery reward', detail: 'Something special. Reach Level 10 to find out.' }] },
];

export type SceneId = 'alley' | 'market' | 'rooftop';
export const SCENES: readonly { id: SceneId; label: string; level: number }[] = [
  { id: 'alley', label: 'Moonlit Alley', level: 1 },
  { id: 'market', label: 'Lantern Market', level: 5 },
  { id: 'rooftop', label: 'Starfall Rooftop', level: 8 },
];

export type GlowId = 'none' | 'rose' | 'aurora' | 'gold';
export const GLOWS: readonly { id: GlowId; label: string; level: number }[] = [
  { id: 'none', label: 'No glow', level: 1 },
  { id: 'rose', label: 'Rose Glow', level: 3 },
  { id: 'aurora', label: 'Aurora Glow', level: 7 },
  { id: 'gold', label: 'Gold Dust', level: 9 },
];

/** Streak milestones from her own daily play streak (any game or check-in counts). */
export const STREAK_REWARDS: readonly { days: number; label: string; detail: string }[] = [
  { days: 3, label: 'Ember Spark', detail: 'A little flame next to your streak.' },
  { days: 7, label: 'Week Glow badge', detail: 'A badge on your Home for a full week.' },
  { days: 14, label: 'Title: Steadfast', detail: 'An extra title you can wear.' },
  { days: 30, label: 'Moon Crown frame', detail: 'A silver frame around your portrait.' },
];

/** "Give Izzy credit": server copy in _companion_credit_config() (20261211230000). XP is hers only. */
export const IZZY_CREDIT = { xpPerCredit: 3, dailyCap: 3 } as const;
export const CREDIT_TEMPLATES: readonly string[] = ['Cooked dinner', 'Went to yoga', 'Cleaned', 'Worked out'];

/** Quick templates for "Send Connor a quest". Uses the existing companion_send_quest RPC. */
export const SEND_TEMPLATES: readonly { id: string; label: string; glyph: string; title: string; note: string }[] = [
  { id: 'date', label: 'Date night', glyph: '♥', title: 'Plan a date night for us', note: 'Pick the place, I’ll pick the outfit.' },
  { id: 'chore', label: 'Chore', glyph: '✦', title: 'Take care of the dishes tonight', note: 'Thank you, my hero.' },
  { id: 'sweet', label: 'Sweet gesture', glyph: '✿', title: 'Write me a sweet note', note: 'A few words from you would make my day.' },
  { id: 'plan', label: 'Plan something', glyph: '☾', title: 'Plan a free weekend outing', note: 'Something fun, no big spending.' },
];
