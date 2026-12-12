/**
 * Izzy's cat companion. Tunable values. The server copies (private.cat_*) are authoritative for
 * prices, fur levels, treats and the unlock level; tests/izzyCat.test.mjs keeps the two in step.
 * Cosmetic only: no XP, no money, nothing random.
 */
export const CAT_CONFIG = {
  unlockLevel: 10,
  defaultName: 'Donut',
  nameMax: 24,
  wordleEpoch: '2021-06-19',
  wordleDaySlack: 1,
} as const;

export type CatStageId = 'kitten' | 'young' | 'show' | 'champion' | 'queen' | 'galaxy';

export type CatStage = {
  id: CatStageId;
  level: number;
  label: string;
  title: string | null;
  blurb: string;
};

/** Growth stages. Traits stack: the tiara stays from 20, the cape from 30. */
export const CAT_STAGES: readonly CatStage[] = [
  { id: 'kitten', level: 10, label: 'Kitten', title: null, blurb: 'Tiny, loud, and already sure she is the main character.' },
  { id: 'young', level: 15, label: 'Young cat', title: null, blurb: 'Found her voice. It is mostly opinions.' },
  { id: 'show', level: 20, label: 'Show cat', title: null, blurb: 'Tiara on. Standards up. Everyone else, take notes.' },
  { id: 'champion', level: 30, label: 'Champion', title: 'Princess', blurb: 'A cape, a title, and zero humility.' },
  { id: 'queen', level: 40, label: 'Queen', title: 'Queen of the Crawl', blurb: 'Every hallway is her runway.' },
  { id: 'galaxy', level: 50, label: 'Galaxy queen', title: 'Queen of the Crawl', blurb: 'Her fur holds a whole night sky now.' },
];

export const CAT_TRAIT_LEVELS = { quips: 15, tiara: 20, cape: 30, galaxyGlow: 50 } as const;

export type CatFurId = 'orange_tabby' | 'calico' | 'tuxedo' | 'white_persian' | 'galaxy';
export const CAT_FURS: readonly { id: CatFurId; label: string; unlockLevel: number }[] = [
  { id: 'orange_tabby', label: 'Orange tabby', unlockLevel: 10 },
  { id: 'calico', label: 'Calico', unlockLevel: 12 },
  { id: 'tuxedo', label: 'Tuxedo', unlockLevel: 18 },
  { id: 'white_persian', label: 'White Persian', unlockLevel: 25 },
  { id: 'galaxy', label: 'Galaxy', unlockLevel: 50 },
];

export type CatSlot = 'eyes' | 'head' | 'neck' | 'back' | 'bowl';
export type CatItemId = 'sunglasses' | 'bow' | 'battle_collar' | 'cape' | 'crown' | 'jingle_bell' | 'golden_bowl';
export type CatItem = { id: CatItemId; label: string; slot: CatSlot; source: 'shop' | 'streak'; price: number | null; streakDays: number | null; emoji: string };

/** Fixed prices in treats. Streak items unlock from the daily-game streak. */
export const CAT_ITEMS: readonly CatItem[] = [
  { id: 'sunglasses', label: 'Sunglasses', slot: 'eyes', source: 'shop', price: 12, streakDays: null, emoji: '🕶️' },
  { id: 'bow', label: 'Bow', slot: 'head', source: 'shop', price: 8, streakDays: null, emoji: '🎀' },
  { id: 'battle_collar', label: 'Battle collar', slot: 'neck', source: 'shop', price: 25, streakDays: null, emoji: '⚔️' },
  { id: 'cape', label: 'Cape', slot: 'back', source: 'shop', price: 40, streakDays: null, emoji: '🦸' },
  { id: 'crown', label: 'Crown', slot: 'head', source: 'shop', price: 60, streakDays: null, emoji: '👑' },
  { id: 'jingle_bell', label: 'Jingle bell', slot: 'neck', source: 'streak', price: null, streakDays: 7, emoji: '🔔' },
  { id: 'golden_bowl', label: 'Golden bowl', slot: 'bowl', source: 'streak', price: null, streakDays: 30, emoji: '🥣' },
];

export type CatGameId = 'word' | 'memory' | 'number' | 'wordle';
export const CAT_GAMES: readonly { id: CatGameId; label: string; treats: number; blurb: string }[] = [
  { id: 'word', label: 'Purr-dle', treats: 3, blurb: 'Guess the daily 5-letter word in 6 tries.' },
  { id: 'memory', label: 'Memory match', treats: 2, blurb: 'Flip cards and find all six pairs.' },
  { id: 'number', label: 'Treat tally', treats: 2, blurb: 'Pick three tiles that add up to the target.' },
  { id: 'wordle', label: 'Wordle paste-in', treats: 3, blurb: 'Paste today’s NYT Wordle share grid.' },
];

/** Original sassy lines from level 15. Shown in a fixed daily rotation, never random. */
export const CAT_QUIPS: readonly string[] = [
  'I did not ask for a quest. I asked for a snack.',
  'Your posture today? Bold choice.',
  'I would clap, but I am holding all this elegance.',
  'Tell the dungeon I am fashionably late.',
  'Treats are not a bribe. They are tribute.',
  'You logged a thing. I am almost impressed.',
  'Rate my entrance. Correct answer: ten.',
  'I am not dramatic. I am accurately expressive.',
];

export type CatFurniture = { id: 'cat_house' | 'cat_tree' | 'litter_box'; label: string; level: number; quip: string };
/** Room furniture. Earned by level, cosmetic, and never shown before it is reached. */
export const CAT_FURNITURE: readonly CatFurniture[] = [
  { id: 'cat_house', label: 'Lil cat house', level: 10, quip: 'A house. Small. Velvet. Acceptable.' },
  { id: 'cat_tree', label: 'Cat tree', level: 15, quip: 'Finally, a throne with a view of the peasants.' },
  { id: 'litter_box', label: 'Litter box', level: 20, quip: 'We do not discuss the box. A queen has needs. Look away.' },
];

