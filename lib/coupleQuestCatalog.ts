import { COUPLE_QUEST_PACK, coupleTitleKey, type CoupleCadence } from './coupleQuestPack.ts';

export type CatalogCadence = CoupleCadence | 'seasonal';

export type CoupleCatalogEntry = {
  key: string;
  title: string;
  description: string;
  cadence: CatalogCadence;
  series: 'v2' | 'v4';
  distinctFrom?: string;
  distinctAction?: string;
};

const V4: readonly CoupleCatalogEntry[] = [
  { key: 'kitchen-co-op', title: 'Cook a New Recipe Together', description: 'Try one new recipe together, even if it turns out imperfect.', cadence: 'weekly', series: 'v4', distinctFrom: 'Evening wind-down', distinctAction: 'new recipe, not the routine wind-down' },
  { key: 'ten-minute-reset', title: 'Ten-Minute Shared Tidy', description: 'Clear one shared space and enjoy the calm afterward.', cadence: 'weekly', series: 'v4', distinctFrom: 'Sunday reset', distinctAction: 'short tidy, not the full Sunday reset' },
  { key: 'two-song-dance', title: 'Two-Song Dance', description: 'Put on two favorite songs and dance without a plan.', cadence: 'weekly', series: 'v4' },
  { key: 'no-screen-breakfast', title: 'No-Screen Breakfast', description: 'Share breakfast with phones out of reach.', cadence: 'weekly', series: 'v4' },
  { key: 'neighborhood-detour', title: 'Explore a New Walking Route', description: 'Take a different route and notice something new.', cadence: 'weekly', series: 'v4', distinctFrom: 'A walk without phones', distinctAction: 'new route, not the phone-free walk' },
  { key: 'gratitude-exchange', title: 'Exchange One Specific Thank-You', description: 'Tell each other one specific thing you appreciated.', cadence: 'weekly', series: 'v4', distinctFrom: 'A real check-in', distinctAction: 'one specific thank-you, not a full check-in' },
  { key: 'choose-the-soundtrack', title: 'Three Songs Each', description: 'Each pick three songs for a shared playlist.', cadence: 'weekly', series: 'v4', distinctFrom: 'Make a shared playlist', distinctAction: 'three songs each, not the full shared playlist' },
  { key: 'sunset-watch', title: 'Sunset Watch', description: 'Find a comfortable spot and watch the sky change.', cadence: 'weekly', series: 'v4' },
  { key: 'mystery-ingredient', title: 'Mystery Ingredient', description: 'Each choose an ingredient for a meal together.', cadence: 'monthly', series: 'v4' },
  { key: 'museum-of-us', title: 'Five Objects, Five Stories', description: 'Pick five household objects and tell their stories.', cadence: 'monthly', series: 'v4', distinctFrom: 'Memory lane', distinctAction: 'objects, not the broader Memory lane' },
  { key: 'photo-re-creation', title: 'Photo Re-creation', description: 'Recreate a favorite old photo with your own camera.', cadence: 'monthly', series: 'v4' },
  { key: 'skill-swap', title: 'Skill Swap', description: 'Teach each other one useful or silly skill.', cadence: 'monthly', series: 'v4' },
  { key: 'local-explorer', title: 'Visit an Unfamiliar Local Spot', description: 'Visit a nearby place neither of you has explored.', cadence: 'monthly', series: 'v4', distinctFrom: 'Try something new', distinctAction: 'unfamiliar spot, not trying anything new' },
  { key: 'letter-for-later', title: 'Letter for Later', description: 'Write a short note to open together next month.', cadence: 'monthly', series: 'v4' },
  { key: 'dream-map', title: 'Sketch a Future Trip', description: 'Sketch a future trip and one practical next step.', cadence: 'monthly', series: 'v4', distinctFrom: 'Our next chapter', distinctAction: 'a trip sketch, not choosing a general shared goal' },
  { key: 'first-warm-walk', title: 'First Warm Walk', description: 'Welcome warmer weather with an unhurried walk.', cadence: 'seasonal', series: 'v4' },
  { key: 'summer-picnic', title: 'Summer Picnic', description: 'Pack something simple and eat outside together.', cadence: 'seasonal', series: 'v4' },
  { key: 'autumn-recipe', title: 'Autumn Recipe', description: 'Cook a seasonal dish and save the recipe.', cadence: 'seasonal', series: 'v4' },
  { key: 'winter-nest', title: 'Create a Cozy Indoor Evening', description: 'Create a cozy evening at home.', cadence: 'seasonal', series: 'v4', distinctFrom: 'At-home movie night', distinctAction: 'a cozy evening, not a movie night' },
  { key: 'season-in-pictures', title: 'Season in Pictures', description: 'Choose five photos from the last three months.', cadence: 'seasonal', series: 'v4' },
];

export const COUPLE_QUEST_CATALOG: readonly CoupleCatalogEntry[] = [
  ...COUPLE_QUEST_PACK.map((quest) => ({
    key: quest.title.trim().toLowerCase().replace(/\s+/g, '-'),
    title: quest.title,
    description: quest.description,
    cadence: quest.cadence,
    series: 'v2' as const,
  })),
  ...V4,
];

export function catalogBoardLabel(entry: CoupleCatalogEntry, existingTitles: readonly string[]): string | null {
  const have = new Set(existingTitles.map(coupleTitleKey));
  if (have.has(coupleTitleKey(entry.title))) return 'On our board';
  if (entry.distinctFrom && entry.distinctAction && have.has(coupleTitleKey(entry.distinctFrom))) {
    return `Different from ${entry.distinctFrom}: ${entry.distinctAction}`;
  }
  return null;
}

/** Seasonal text stays on the card. The existing create call only stores weekly or monthly. */
export function catalogCreateCadence(entry: CoupleCatalogEntry): CoupleCadence {
  return entry.cadence === 'seasonal' ? 'monthly' : entry.cadence;
}
