/**
 * Tunable word lists for free journal suggestions. Pure data: no network, no AI.
 * Edit these to change what the journal picks up. Tests in tests/journalSuggest.test.mjs.
 */
export type Concept = {
  key: string;
  /** Words or short phrases (lowercase). A word matches with common endings (s, es, ed, ing). */
  words: string[];
  /** Title for a new quest or to-do. */
  title: string;
  /** create_scheduled_quest domain. */
  domain: 'hygiene' | 'home' | 'mental_health' | 'personal_growth' | 'finance' | 'career' | 'relationships' | 'physical_health';
};

export const CONCEPTS: Concept[] = [
  { key: 'golf', words: ['golf', 'golfing', 'driving range', 'range session', 'simulator', 'putting', 'tee time'], title: 'Practice golf', domain: 'physical_health' },
  { key: 'gym', words: ['gym', 'workout', 'work out', 'worked out', 'lift', 'lifting', 'weights', 'yoga', 'pilates', 'exercise', 'exercised', 'spin class'], title: 'Go to the gym', domain: 'physical_health' },
  { key: 'run', words: ['run', 'ran', 'jog', 'jogged', 'running'], title: 'Go for a run', domain: 'physical_health' },
  { key: 'walk', words: ['walk', 'walked', 'steps', 'stroll'], title: 'Go for a walk', domain: 'physical_health' },
  { key: 'water', words: ['water', 'hydrate', 'hydrated', 'glass of water'], title: 'Drink water', domain: 'physical_health' },
  { key: 'shower', words: ['shower', 'showered', 'showering', 'bath'], title: 'Shower', domain: 'hygiene' },
  { key: 'teeth', words: ['teeth', 'brush teeth', 'floss', 'flossed', 'brushing'], title: 'Brush teeth', domain: 'hygiene' },
  { key: 'skincare', words: ['skincare', 'skin care', 'face wash'], title: 'Skincare', domain: 'hygiene' },
  { key: 'packages', words: ['package', 'packages', 'mail', 'parcel', 'delivery'], title: 'Get the packages', domain: 'home' },
  { key: 'breakfast', words: ['breakfast', 'brunch'], title: 'Make breakfast', domain: 'home' },
  { key: 'cook', words: ['cook', 'cooked', 'dinner', 'lunch', 'meal prep', 'meal'], title: 'Cook a meal', domain: 'home' },
  { key: 'dishes', words: ['dishes', 'dishwasher'], title: 'Do the dishes', domain: 'home' },
  { key: 'laundry', words: ['laundry', 'folded', 'fold clothes'], title: 'Do laundry', domain: 'home' },
  { key: 'clean', words: ['clean', 'cleaned', 'cleaning', 'tidy', 'tidied', 'vacuum', 'vacuumed', 'chores', 'chore'], title: 'Clean up', domain: 'home' },
  { key: 'trash', words: ['trash', 'garbage', 'recycling'], title: 'Take out the trash', domain: 'home' },
  { key: 'groceries', words: ['groceries', 'grocery', 'grocery store'], title: 'Get groceries', domain: 'home' },
  { key: 'sleep', words: ['sleep', 'slept', 'nap', 'bed early', 'lights out'], title: 'Sleep on time', domain: 'physical_health' },
  { key: 'read', words: ['read', 'reading', 'book'], title: 'Read', domain: 'personal_growth' },
  { key: 'meditate', words: ['meditate', 'meditated', 'meditation', 'journal'], title: 'Meditate', domain: 'mental_health' },
  { key: 'stretch', words: ['stretch', 'stretched', 'stretching', 'mobility'], title: 'Stretch', domain: 'physical_health' },
  { key: 'outfit', words: ['outfit', 'outfits'], title: 'Plan an outfit', domain: 'relationships' },
];

/** Past or finished wording. Any of these makes a DONE card. */
export const DONE_WORDS = ['went', 'did', 'done', 'finished', 'completed', 'practiced', 'practised', 'made', 'got', 'took', 'ate', 'drank', 'cooked', 'cleaned', 'walked', 'ran', 'showered', 'brushed', 'worked out', 'hit', 'played', 'picked up', 'bought', 'washed', 'folded', 'read', 'slept', 'had'];
/** Adjectives that end in -ed but are not finished actions. */
export const ED_NOT_DONE = ['need', 'tired', 'bored', 'excited', 'worried', 'stressed', 'scared', 'interested', 'red', 'bed', 'shed', 'speed', 'seed', 'feed', 'indeed', 'married', 'used', 'supposed', 'kinda wired', 'wired', 'relaxed', 'blessed'];
/** Future or intent wording. Any of these makes a TO-DO card, so nothing is credited early. Wins over DONE words. */
export const TODO_WORDS = ['plan on', 'plan to', 'planning to', 'planning on', 'gonna', 'going to', 'need to', 'needs to', 'have to', 'has to', 'got to', 'gotta', 'want to', 'wanna', 'should', 'must', 'later', 'will', "'ll", 'tomorrow', 'tonight', 'about to', 'hope to', 'remember to', 'need'];
/** Negation drops the clause. */
export const NEGATION_WORDS = ["didn't", 'didnt', 'did not', "don't", 'dont', 'do not', "haven't", 'have not', "hasn't", "wasn't", "won't", 'never', 'not yet', 'forgot', 'skipped', 'missed', "couldn't", "can't", 'cant', 'no time'];
/** Words that turn a dated clause into a PLANNED card. */
export const EVENT_WORDS = ['party', 'parties', 'dinner', 'brunch', 'lunch', 'appointment', 'appt', 'concert', 'game', 'wedding', 'birthday', 'shower', 'meeting', 'reservation', 'trip', 'flight', 'date night', 'date', 'show', 'movie', 'tee time', 'practice', 'class', 'event', 'visit', 'christmas', 'thanksgiving', 'holiday'];
/** Clauses that are filler, never a card. */
export const IGNORE_PHRASES = ['follow up', 'talk later', 'good morning', 'good night', 'love you', 'kiss', 'hug', 'cuddle'];
/** Shared wording. "we both" means a to-do for both of you; "together" means a shared quest sent to your partner. */
export const BOTH_WORDS = ['we both', 'both of us', 'we', "we're", "we'll", 'us', 'our'];
export const TOGETHER_WORDS = ['together', 'with izzy', 'with connor', 'with my partner'];
/** Pronouns that clearly mean the partner, by partner first name. */
export const PARTNER_PRONOUNS: Record<string, string[]> = { izzy: ['she', 'my partner', 'my girlfriend', 'my gf'], connor: ['he', 'my partner', 'my boyfriend', 'my bf'] };
/** To-dos in the same sentence merge into one card only within a group ("shower and brush teeth"). */
export const MERGE_GROUPS: string[][] = [['shower', 'teeth', 'skincare'], ['dishes', 'trash', 'clean', 'laundry']];
