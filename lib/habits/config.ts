/**
 * Core Habits: the one tunable config for the seven habits (Connor only, never shared with Izzy).
 *
 * Every threshold, goal and XP value lives in this file. The database keeps a copy in
 * private.core_habit_tiers so the server can pay XP without trusting the browser. The copy is
 * generated from this file: run `node scripts/habits-config-sql.mjs` to print the SQL, and
 * tests/coreHabits.test.mjs fails if the migration seed drifts from this file.
 * To retune a live database, run the printed "update" block (no deploy for the thresholds).
 *
 * How a habit climbs (mirrors the Health specialist stages in lib/specialists/health.ts and the
 * level curve in lib/level.ts):
 *  - A period is a game week (Monday 05:00 to Monday 05:00) or, for savings, a calendar month.
 *  - A slot is one game day (savings: the month). A slot qualifies when its value reaches the
 *    tier's amount. A period is met when `goal` slots qualified.
 *  - Tier = the highest tier unlocked by EITHER the best run of met periods in a row (all-time
 *    best, so a tier never goes back down) OR the habit's own level. Habit level uses the same
 *    curve as the character (levelFor) on the XP earned by that habit alone.
 *  - A tier-up applies from the next period, so the goalposts never move mid-week.
 *  - Nothing is ever taken away. A missed period only resets the current run.
 *  - XP is paid once per slot (up to `goal` slots a period) plus a bonus when the period is met.
 *  - Values are whole numbers: minutes, pages, lines, sessions, hangouts, percent of income.
 *    No dollar amounts are ever stored.
 *
 * Overlap rules (see docs/core-habits.md): Move 20, golf rounds and device activity already pay
 * for the movement itself, so Exercise pays only its weekly bonus. Lights Out rewards the bedtime,
 * Sleep rewards the hours. Golf is not counted as a new skill.
 */

export const HABIT_KEYS = ['exercise', 'sleep', 'reading', 'skill', 'friends', 'gratitude', 'savings'] as const;
export type HabitKey = (typeof HABIT_KEYS)[number];

export type HabitCadence = 'week' | 'month';
/** How manual logs in one slot combine: running total or best value. */
export type SlotMode = 'sum' | 'max';
export type HabitUnit = 'minutes' | 'hours' | 'pages' | 'lines' | 'sessions' | 'hangouts' | 'percent';

export type HabitTier = {
  /** Value a slot needs to qualify. Minutes, pages, lines, sessions, hangouts or percent. */
  amount: number;
  /** Qualifying slots a period needs to be met (days a week; savings: 1 a month). */
  goal: number;
  /** XP for each qualifying slot, paid for at most `goal` slots a period. */
  eventXp: number;
  /** XP when the period is met. */
  bonusXp: number;
  /** Best run of met periods in a row that unlocks this tier. */
  unlockRun: number;
  /** Habit level (levelFor on this habit's own XP) that unlocks this tier. */
  unlockHabitLevel: number;
};

export type HabitDef = {
  key: HabitKey;
  title: string;
  /** One line shown under the title. */
  blurb: string;
  cadence: HabitCadence;
  slotMode: SlotMode;
  unit: HabitUnit;
  /** quests.domain for the completed-quest row that carries the XP. */
  domain: 'physical_health' | 'personal_growth' | 'relationships' | 'mental_health' | 'finance';
  /** A slot value above this does not qualify (sleep 7 to 9 hours). null = no ceiling. */
  maxAmount: number | null;
  /** Largest value one log may add (sanity cap, enforced in SQL). */
  maxLog: number;
  /** One-tap log values shown as buttons. The first is the tier-1 style small step. */
  quick: readonly number[];
  /** Label on the log button, e.g. "Log a hangout". */
  logLabel: string;
  tiers: readonly HabitTier[];
};

const t = (amount: number, goal: number, eventXp: number, bonusXp: number, unlockRun: number, unlockHabitLevel: number): HabitTier =>
  ({ amount, goal, eventXp, bonusXp, unlockRun, unlockHabitLevel });

export const HABITS: readonly HabitDef[] = [
  {
    key: 'exercise', title: 'Exercise', blurb: 'Build up to 30 minutes of movement a day.',
    cadence: 'week', slotMode: 'sum', unit: 'minutes', domain: 'physical_health', maxAmount: null, maxLog: 600,
    quick: [10, 20, 30], logLabel: 'Log movement',
    // Move 20, golf rounds and device activity already pay for the movement itself, so no per-day XP here.
    tiers: [t(10, 3, 0, 6, 0, 1), t(15, 4, 0, 8, 2, 3), t(20, 5, 0, 10, 4, 5), t(30, 6, 0, 14, 8, 8)],
  },
  {
    key: 'sleep', title: 'Sleep', blurb: 'Work up to 7 to 9 hours a night.',
    cadence: 'week', slotMode: 'max', unit: 'hours', domain: 'physical_health', maxAmount: 540, maxLog: 960,
    quick: [390, 420, 480], logLabel: 'Log last night',
    tiers: [t(390, 4, 2, 4, 0, 1), t(420, 4, 2, 6, 2, 3), t(420, 5, 3, 8, 4, 5), t(420, 6, 3, 10, 8, 8)],
  },
  {
    key: 'reading', title: 'Reading', blurb: 'Grow toward a book a week, 50 pages a day.',
    cadence: 'week', slotMode: 'sum', unit: 'pages', domain: 'personal_growth', maxAmount: null, maxLog: 1000,
    quick: [10, 20, 50], logLabel: 'Log pages',
    tiers: [t(10, 3, 2, 4, 0, 1), t(20, 4, 2, 6, 2, 3), t(35, 5, 3, 8, 4, 5), t(50, 6, 3, 12, 8, 8)],
  },
  {
    key: 'skill', title: 'New skill', blurb: 'Practice one new skill. Log each session.',
    cadence: 'week', slotMode: 'max', unit: 'sessions', domain: 'personal_growth', maxAmount: null, maxLog: 1,
    quick: [1], logLabel: 'Log practice',
    tiers: [t(1, 1, 3, 3, 0, 1), t(1, 2, 3, 5, 2, 3), t(1, 3, 3, 8, 4, 5)],
  },
  {
    key: 'friends', title: 'Friends', blurb: 'See friends, building to 3 times a week.',
    cadence: 'week', slotMode: 'max', unit: 'hangouts', domain: 'relationships', maxAmount: null, maxLog: 1,
    quick: [1], logLabel: 'Log a hangout',
    tiers: [t(1, 1, 4, 3, 0, 1), t(1, 2, 4, 5, 2, 3), t(1, 3, 4, 8, 4, 5)],
  },
  {
    key: 'gratitude', title: 'Gratitude', blurb: 'One line before bed, up to 3 things nightly.',
    cadence: 'week', slotMode: 'max', unit: 'lines', domain: 'mental_health', maxAmount: null, maxLog: 10,
    quick: [1, 3], logLabel: 'Log gratitude',
    tiers: [t(1, 3, 2, 3, 0, 1), t(1, 5, 2, 5, 2, 3), t(3, 5, 3, 7, 4, 5), t(3, 6, 3, 10, 8, 8)],
  },
  {
    key: 'savings', title: 'Savings', blurb: 'Save something every month, up to 20% of income.',
    cadence: 'month', slotMode: 'max', unit: 'percent', domain: 'finance', maxAmount: null, maxLog: 100,
    quick: [1, 5, 10, 20], logLabel: 'Log savings',
    // Percent of income only. 1 means "saved any amount". Never a dollar figure.
    tiers: [t(1, 1, 5, 0, 0, 1), t(5, 1, 6, 0, 1, 3), t(10, 1, 8, 0, 2, 5), t(15, 1, 10, 0, 4, 8), t(20, 1, 12, 0, 6, 10)],
  },
];

export const HABIT_BY_KEY: Readonly<Record<HabitKey, HabitDef>> = Object.fromEntries(HABITS.map((habit) => [habit.key, habit])) as Record<HabitKey, HabitDef>;

/** Settings used by the auto-tracking hooks (copied to private.core_habit_settings). */
export const HABIT_SETTINGS = {
  /** Minutes a saved golf round counts as movement for the Exercise habit. */
  golfRoundMinutes: 60,
  /** Minutes the Move 20 quest counts as when it is completed. */
  move20Minutes: 20,
  /** Monarch categories that count as income / savings, as case-insensitive regex. Percent only is stored. */
  incomeCategoryPattern: 'paycheck|income',
  savingsCategoryPattern: 'savings|investment|brokerage|retirement',
  /** How many game days back a log or auto-sync may fill (today counts as day 0). */
  lookbackDays: 2,
} as const;
