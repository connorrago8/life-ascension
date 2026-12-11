import type { AssignmentSuggestion } from './types';

/**
 * Suggests new quests from journal text. Runs on the device and never creates anything:
 * every suggestion needs a tap. Only plain intentions are picked up ("tomorrow I need to
 * call the bank", "Izzy should book dinner"). Questions, negations, hedges, past tense and
 * talk about anyone but the bonded partner are ignored.
 */

const SELF_MODAL = "(?:need to|needs to|have to|got to|gotta|must|should|ought to|plan to|planning to|am going to|'m going to|'re going to|going to|gonna|will|'ll)";
const WHEN = '(?:tomorrow|today|tonight|later|this morning|this afternoon|this evening|next week)';
const SELF = new RegExp(`^(?:${WHEN}[, ]+)?(?:(?:i|we)\\s*${SELF_MODAL}|(?:remember to|don't forget to|dont forget to|make sure (?:i|we) ))\\s*(.+)$`, 'i');
const SELF_I_LL = /^(?:(?:tomorrow|today|tonight|later)[, ]+)?(?:i|we)'ll\s+(.+)$/i;
const NEGATION = /\b(didn'?t|did not|don'?t|do not|haven'?t|have not|hasn'?t|not yet|never|couldn'?t|could not|can'?t|won'?t|wasn'?t|forgot|skipped|missed|no need)\b/i;
const HEDGE = /\b(maybe|i think|probably|perhaps|might|sort of|kind of|hopefully|if i|if we|i wish|someday)\b/i;
const NOT_A_VERB = new Set(['be', 'feel', 'have', 'get', 'see', 'think', 'hope', 'like', 'love', 'miss', 'know', 'understand', 'try', 'probably', 'hopefully', 'maybe', 'also', 'just', 'really', 'stop', 'worry']);
const TRAILING_WHEN = /[\s,]+(?:tomorrow|today|tonight|later|this morning|this afternoon|this evening|next week|asap|as well|too)$/i;

const DOMAIN_WORDS: [string, RegExp][] = [
  ['finance', /\b(bank|pay|bill|bills|budget|rent|card|loan|tax|taxes|invoice|insurance|savings?)\b/i],
  ['home', /\b(clean|laundry|dishes|trash|kitchen|vacuum|garage|yard|organi[sz]e|groceries|grocery|repair|fix)\b/i],
  ['physical_health', /\b(gym|workout|walk|run|stretch|doctor|dentist|appointment|meds|medication|sleep|exercise)\b/i],
  ['career', /\b(email|emails|meeting|boss|report|work|client|resume|interview|project|deadline)\b/i],
  ['relationships', /\b(mom|dad|mother|father|sister|brother|friend|date|dinner|anniversary|birthday|gift|text|call back)\b/i],
  ['mental_health', /\b(journal|meditate|therapy|therapist|breathe|rest)\b/i],
];

export function inferDomain(title: string): string {
  const hit = DOMAIN_WORDS.find(([, pattern]) => pattern.test(title));
  return hit ? hit[0] : 'personal_growth';
}

export function splitSentences(raw: string): string[] {
  const parts: string[] = [];
  for (const chunk of (raw ?? '').replace(/\r/g, '').split(/(?<=[.!?;\n])/)) {
    const text = chunk.trim();
    if (!text || /\?\s*$/.test(text)) continue;
    parts.push(...text.replace(/[.!;\n]+$/g, '').split(/,?\s+(?:and|but|then|also)\s+(?=(?:i|we|izzy|connor|my partner|tomorrow|today)\b)/i));
  }
  return parts.map(part => part.trim()).filter(Boolean);
}

function cleanTitle(rest: string): { title: string; dayOffset: 0 | 1 } | null {
  let text = rest.trim().replace(/^to\s+/i, '').replace(/[.!,\s]+$/g, '');
  let dayOffset: 0 | 1 = 0;
  for (let i = 0; i < 2; i++) {
    const trailing = text.match(TRAILING_WHEN);
    if (!trailing) break;
    if (/tomorrow/i.test(trailing[0])) dayOffset = 1;
    text = text.slice(0, trailing.index).trim();
  }
  const words = text.split(/\s+/).filter(Boolean);
  if (words.length < 2 || words.length > 12 || NOT_A_VERB.has(words[0].toLowerCase())) return null;
  const title = text.charAt(0).toUpperCase() + text.slice(1);
  return title.length > 120 ? null : { title, dayOffset };
}

function escape(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** Names a sentence may use for the bonded partner. Empty when there is no active bond. */
export function partnerAliases(partnerName: string | null | undefined): string[] {
  const name = (partnerName ?? '').trim();
  if (!name) return [];
  const first = name.split(/\s+/)[0];
  return [...new Set([name, first])];
}

export type SuggestOptions = {
  /** Partner display name when an active bond exists; null or empty means partner suggestions stay off. */
  partnerName: string | null;
  /** True only when the bond is active. */
  bonded: boolean;
};

export function suggestJournalAssignments(raw: string, options: SuggestOptions): AssignmentSuggestion[] {
  const aliases = options.bonded ? partnerAliases(options.partnerName) : [];
  const names = [...aliases, 'my partner'].map(escape).join('|');
  const partner = aliases.length
    ? new RegExp(`^(?:(?:${WHEN})[, ]+)?(?:${names})\\s+(?:should|needs to|has to|must|ought to)\\s+(.+)$`, 'i')
    : null;
  const askPartner = aliases.length ? new RegExp(`^(?:ask|tell|remind)\\s+(?:${names})\\s+to\\s+(.+)$`, 'i') : null;
  const out = new Map<string, AssignmentSuggestion>();
  for (const sentence of splitSentences(raw)) {
    if (NEGATION.test(sentence) || HEDGE.test(sentence)) continue;
    if (/\b(yesterday|last night|last week)\b/i.test(sentence)) continue;
    const toPartner = sentence.match(partner ?? /$^/) ?? sentence.match(askPartner ?? /$^/);
    const mine = toPartner ? null : sentence.match(SELF) ?? sentence.match(SELF_I_LL);
    const rest = toPartner?.[1] ?? mine?.[1];
    if (!rest) continue;
    const cleaned = cleanTitle(rest);
    if (!cleaned) continue;
    const kind = toPartner ? 'partner' : 'self';
    if (/^tomorrow\b/i.test(sentence)) cleaned.dayOffset = 1;
    const id = `${kind}:${cleaned.title.toLowerCase()}`;
    if (!out.has(id)) out.set(id, { id, kind, title: cleaned.title, domain: inferDomain(cleaned.title), dayOffset: cleaned.dayOffset });
  }
  return [...out.values()];
}
