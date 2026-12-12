import { findDate, findTime } from '../../plans/dates.ts';
import { BOTH_WORDS, CONCEPTS, DONE_WORDS, ED_NOT_DONE, EVENT_WORDS, IGNORE_PHRASES, MERGE_GROUPS, NEGATION_WORDS, PARTNER_PRONOUNS, TODO_WORDS, TOGETHER_WORDS, type Concept } from './config.ts';

/**
 * Free journal suggestions: word matching only, runs on the device, never applies anything.
 * Each clause gets a subject (me, partner, both), a tense (done, todo, negated, none) and the
 * concepts it mentions. Cards are built from that and the user's real open quests.
 */
export type Subject = 'me' | 'partner' | 'both';
export type Tense = 'done' | 'todo' | 'negated' | 'none';
export type Clause = { text: string; subject: Subject; tense: Tense; together: boolean; concepts: string[]; sentence: number };

export type CardKind = 'complete' | 'done_new' | 'credit' | 'todo' | 'send' | 'plan';
export type Card = {
  /** Stable per game day, so a follow-up entry never repeats a card. */
  key: string;
  kind: CardKind;
  title: string;
  /** For 'complete'. */
  questId?: string;
  dueDate?: string;
  domain?: string;
  /** 'todo' for both of you also sends your partner the same quest. 'plan' shows on both boards. */
  both?: boolean;
  /** 'plan' only. */
  date?: string;
  time?: string | null;
};

export type OpenQuest = { quest_id: string; title: string; due_date: string };
export type SuggestInput = { text: string; today: string; partnerName: string | null; bonded: boolean; canCredit: boolean; openQuests: OpenQuest[] };

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const phrase = (words: string[]) => new RegExp(`(?:^|[^a-z'])(?:${words.map(w => esc(w)).join('|')})(?=$|[^a-z'])`, 'i');
const NEG = phrase(NEGATION_WORDS);
const TODO = phrase(TODO_WORDS.filter(w => w !== "'ll"));
const TODO_LL = /[a-z]'ll\b/i;
const DONE = phrase(DONE_WORDS);
const IGNORE = phrase(IGNORE_PHRASES);
const BOTH = phrase(BOTH_WORDS);
const TOGETHER = phrase(TOGETHER_WORDS);
const EVENT = phrase(EVENT_WORDS);
const ED_SKIP = new Set(ED_NOT_DONE);

function conceptRegex(c: Concept): RegExp {
  return new RegExp(`\\b(?:${c.words.map(w => esc(w).replace(/\\? /g, '\\s+')).join('|')})(?:s|es|ed|ing)?\\b`, 'i');
}
const CONCEPT_RES = CONCEPTS.map(c => ({ c, re: conceptRegex(c) }));

/** Concept keys in order of first appearance. */
export function conceptsIn(text: string): string[] {
  return CONCEPT_RES.map(({ c, re }) => ({ key: c.key, at: text.search(re) })).filter(x => x.at >= 0).sort((a, b) => a.at - b.at).map(x => x.key);
}

function isDone(text: string): boolean {
  if (DONE.test(text)) return true;
  for (const m of text.toLowerCase().matchAll(/\b([a-z]{3,})ed\b/g)) if (!ED_SKIP.has(m[0]) && !ED_SKIP.has(m[1])) return true;
  return false;
}

function tenseOf(text: string): Tense {
  if (NEG.test(text)) return 'negated';
  if (TODO.test(text) || TODO_LL.test(text)) return 'todo';
  if (isDone(text)) return 'done';
  return 'none';
}

/** Splits into sentences, then clauses on and/but/so/then, and "now" before an -ing verb. */
export function splitClauses(raw: string): { text: string; sentence: number }[] {
  const cleaned = (raw ?? '').replace(/\r/g, '').replace(/\s*(?:\(:|:\)|:D|;\)|:-\)|:\(|<3)\s*/g, '. ').replace(/[“”]/g, '"').replace(/[‘’]/g, "'");
  const out: { text: string; sentence: number }[] = [];
  cleaned.split(/(?<=[.!?\n])\s*/).forEach((s, sentence) => {
    const text = s.replace(/[.!?\n]+$/g, '').trim();
    if (!text || /\?$/.test(s.trim())) return;
    for (const part of text.split(/,?\s+(?:and|but|so|then|plus)\s+|,\s+|\s+now\s+(?=[a-z]+ing\b)/i)) {
      const p = part.trim();
      if (p) out.push({ text: p, sentence });
    }
  });
  return out;
}

export function partnerPattern(partnerName: string | null): RegExp | null {
  const first = (partnerName ?? '').trim().split(/\s+/)[0]?.toLowerCase();
  if (!first) return null;
  const words = [first, 'my partner', ...(PARTNER_PRONOUNS[first] ?? [])];
  return new RegExp(`^(?:${words.map(esc).join('|')})(?:'s)?\\b`, 'i');
}

/** Classifies each clause. A clause without its own subject or tense inherits them from the clause before it in the same sentence. */
export function classify(raw: string, partnerName: string | null): Clause[] {
  const partner = partnerPattern(partnerName);
  const out: Clause[] = [];
  let prev: Clause | null = null;
  for (const { text, sentence } of splitClauses(raw)) {
    const lead = text.replace(/^(?:(?:later|today|tonight|tomorrow|this morning|also|then|and|so)[, ]+)+/i, '');
    let subject: Subject | null = null;
    if (partner?.test(lead)) subject = 'partner';
    else if (/^(?:i|i'm|im|i've|me)\b/i.test(lead)) subject = 'me';
    else if (/^(?:we|we're|we've|we'll|us|both of us)\b/i.test(lead) || BOTH.test(lead.split(/\s+/).slice(0, 3).join(' '))) subject = 'both';
    const same = prev && prev.sentence === sentence ? prev : null;
    let tense = tenseOf(text);
    if (tense === 'none' && same && subject === null && same.tense !== 'negated') tense = same.tense;
    if (tense === 'none' && /^(?:[a-z]+ing)\b/i.test(lead)) tense = 'todo';
    if (tense === 'none' && subject === null && /^(?:drink|get|go|do|make|take|call|clean|buy|pick|brush|shower|walk|read|plan|book|pay|text)\b/i.test(lead)) tense = 'todo';
    const clause: Clause = { text, subject: subject ?? same?.subject ?? 'me', tense, together: TOGETHER.test(text), concepts: conceptsIn(text), sentence };
    out.push(clause);
    prev = clause;
  }
  return out;
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const conceptBy = (key: string) => CONCEPTS.find(c => c.key === key)!;
const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60);

/** Title from a clause: drops the subject, helper verbs and time words. */
export function clauseTitle(text: string, partner: RegExp | null): string {
  let t = text.replace(/[!?.]+$/g, '').trim();
  if (partner) t = t.replace(partner, '');
  t = t.replace(/^(?:i|we|we both|both of us|i'm|we're|me)\b\s*/i, '')
    .replace(/^(?:(?:also|then|still|just|really|both|later today|later|today|tonight|tomorrow)\s+)+/i, '')
    .replace(/^(?:plan(?:ning)? (?:on|to)|gonna|going to|need to|needs to|have to|has to|got to|gotta|want to|wanna|should|will|must|about to|remember to|need)\s+/i, '')
    .replace(/\s+(?:today|now|later|tonight|tomorrow|this morning|for now)$/i, '')
    .trim();
  return cap(t).slice(0, 80);
}

const plural = (w: string) => /[^aeiou]y$/i.test(w) ? w.slice(0, -1) + 'ies' : /s$/i.test(w) ? w : w + 's';

/** Event title for a PLANNED card: "Later today we have 2 Christmas's party" -> "2 Christmas parties". */
export function planTitle(text: string): string {
  let t = text.replace(/[!?.]+$/g, '');
  const hit = findDate(t, '2000-01-01');
  if (hit) t = t.slice(0, hit.start) + ' ' + t.slice(hit.end);
  const time = findTime(t);
  if (time) t = t.slice(0, time.start) + ' ' + t.slice(time.end);
  t = t.replace(/^\s*(?:later|also)?\s*(?:we|i|izzy|connor)?\s*(?:have|has|got|are going to|'re going to|going to|gonna|will go to|go to|have a|got a)\s+/i, '')
    .replace(/^\s*(?:we|i)\s+(?:have|got)\s+/i, '')
    .replace(/(\w)['’]s\b/g, '$1')
    .replace(/\s{2,}/g, ' ').trim();
  const many = /^(\d+)\s+(.*)$/.exec(t);
  if (many && +many[1] > 1) {
    const words = many[2].split(' ');
    words[words.length - 1] = plural(words[words.length - 1]);
    t = words.join(' ');
  }
  return cap(t).slice(0, 80);
}

function matchQuest(concept: string, open: OpenQuest[]): OpenQuest | null {
  const re = CONCEPT_RES.find(x => x.c.key === concept)?.re;
  return re ? open.find(q => re.test(q.title)) ?? null : null;
}

/** Builds the cards for one entry. Pure; the caller removes cards already confirmed or skipped today. */
export function suggestCards(input: SuggestInput): Card[] {
  const partner = input.bonded ? partnerPattern(input.partnerName) : null;
  const clauses = classify(input.text, input.bonded ? input.partnerName : null);
  const cards = new Map<string, Card>();
  const add = (c: Card) => { if (c.title && !cards.has(c.key)) cards.set(c.key, c); };
  const plansBySentence = new Map<number, Card>();

  // Pass 1: PLANNED cards (a date plus an event word, or "we have ...").
  for (const c of clauses) {
    if (c.tense === 'negated') continue;
    const date = findDate(c.text, input.today);
    if (!date || !(EVENT.test(c.text) || /\b(?:we|i)\s+(?:have|got)\b/i.test(c.text))) continue;
    if (c.tense === 'done' && date.date <= input.today && !/\blater\b/i.test(c.text)) continue;
    const title = planTitle(c.text);
    if (!title || title.split(' ').length > 10) continue;
    const both = c.subject !== 'me' || c.together;
    const card: Card = { key: `plan:${date.date}:${slug(title)}`, kind: 'plan', title, date: date.date, time: findTime(c.text)?.time ?? null, both: both && input.bonded };
    add(card); plansBySentence.set(c.sentence, card);
  }

  // Pass 2: everything else, merging adjacent same-sentence to-dos for the same people.
  let lastTodo: Card | null = null; let lastSentence = -1;
  for (const c of clauses) {
    if (c.tense === 'negated' || IGNORE.test(c.text)) { lastTodo = null; continue; }
    if (plansBySentence.get(c.sentence) && findDate(c.text, input.today) && (EVENT.test(c.text) || /\b(?:we|i)\s+(?:have|got)\b/i.test(c.text))) continue;
    const primary = c.concepts[0] ? conceptBy(c.concepts[0]) : null;
    if (c.tense === 'done') {
      lastTodo = null;
      if (c.subject === 'partner') {
        if (!input.canCredit) continue;
        const title = clauseTitle(c.text, partner);
        if (title.split(' ').length < 2) continue;
        add({ key: `credit:${primary?.key ?? slug(title)}`, kind: 'credit', title });
        continue;
      }
      if (!primary) continue;
      const quest = matchQuest(primary.key, input.openQuests);
      if (quest) add({ key: `complete:${quest.quest_id}`, kind: 'complete', title: quest.title, questId: quest.quest_id, dueDate: quest.due_date });
      else add({ key: `done:${primary.key}`, kind: 'done_new', title: primary.title, domain: primary.domain });
      continue;
    }
    if (c.tense !== 'todo') { lastTodo = null; continue; }
    if (c.subject === 'partner') continue; // Their own plans are theirs: never credited, never assigned from here.
    const plan = plansBySentence.get(c.sentence);
    if (c.together || (c.subject === 'both' && !primary)) {
      if (!input.bonded) continue;
      let title = clauseTitle(c.text, partner).replace(/\s+together$/i, '');
      if (title.split(' ').length < 2) continue;
      if (plan) title = `${title} for ${plan.title.replace(/^\d+\s+/, '')}`.slice(0, 80);
      title = `${title} together`.slice(0, 80);
      add({ key: `send:${slug(title)}`, kind: 'send', title, both: true });
      lastTodo = null; continue;
    }
    if (!primary) { lastTodo = null; continue; }
    if (matchQuest(primary.key, input.openQuests)) { lastTodo = null; continue; } // Already on your board.
    const both = c.subject === 'both' && input.bonded;
    const group = MERGE_GROUPS.find(g => g.includes(primary.key));
    const lastKey = lastTodo?.key.split(/[:+]/).pop() ?? '';
    if (lastTodo && group?.includes(lastKey) && lastSentence === c.sentence && !!lastTodo.both === both && lastTodo.kind === 'todo') {
      cards.delete(lastTodo.key);
      const prev: Card = lastTodo;
      lastTodo = { ...prev, key: `${prev.key}+${primary.key}`, title: `${prev.title} & ${primary.title.toLowerCase()}` };
      add(lastTodo);
    } else {
      lastTodo = { key: `todo:${primary.key}`, kind: 'todo', title: primary.title, domain: primary.domain, both };
      add(lastTodo);
    }
    lastSentence = c.sentence;
  }
  return [...cards.values()];
}
