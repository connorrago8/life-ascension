/**
 * Life Journal claim classifier. Runs on the device. Only the claim code is sent to the
 * database (complete_assigned_quest_from_claim); the journal text is never stored or sent.
 *
 * Only an explicit first-person past completion counts. Intentions, negations, another
 * person's activity and hedged statements never complete a quest.
 */
export type JournalClaim = 'completed' | 'intention' | 'negated' | 'other_person' | 'uncertain' | 'none';

const NEGATION = /\b(didn'?t|did not|haven'?t|have not|hasn'?t|not yet|never|couldn'?t|could not|wasn'?t able|forgot|skipped|missed)\b/;
const INTENTION = /\b(need to|needs to|going to|gonna|will|plan to|planning to|want to|should|have to|tomorrow|later|tonight i'?ll|i'?ll)\b/;
const HEDGE = /\b(maybe|i think|probably|sort of|kind of|partly|partially|almost|tried to|attempted|half)\b/;
const FIRST_PERSON = /\b(i|we|i'?ve|we'?ve|me and|together)\b/;
const PAST_DONE = /\b(did|done|finished|completed|wrapped up|took care of|took out|brushed|folded|recycled|did the|handled|made|cleaned|cooked|walked|called|went|paid|planned|booked|picked up|put away|washed|organized|fixed|bought|texted|wrote|read|ran|worked out|[a-z]{3,}ed)\b/;
const OTHER_SUBJECT = /^\s*(she|he|they|izzy|my partner|her|his)\b/;

export function classifyJournalClaim(raw: string): JournalClaim {
  const text = (raw ?? '').toLowerCase().replace(/\s+/g, ' ').trim();
  if (!text) return 'none';
  if (NEGATION.test(text)) return 'negated';
  if (INTENTION.test(text)) return 'intention';
  if (OTHER_SUBJECT.test(text) && !FIRST_PERSON.test(text)) return 'other_person';
  if (HEDGE.test(text)) return 'uncertain';
  if (FIRST_PERSON.test(text) && PAST_DONE.test(text)) return 'completed';
  if (/^(done|finished|completed)\b/.test(text)) return 'completed';
  return 'none';
}

export const CLAIM_MESSAGE: Record<JournalClaim, string> = {
  completed: 'Completed from your journal. You can undo or correct it.',
  intention: 'That reads as a plan, so nothing was completed.',
  negated: "That says it hasn't happened yet, so nothing was completed. No penalty.",
  other_person: "That describes someone else's activity, so nothing was completed for you.",
  uncertain: 'That sounds unsure. Tap Mark complete if it really happened.',
  none: "I couldn't tell whether it happened. Nothing was completed.",
};

/** The selected quest provides context, but an unrelated past action must not
 * silently complete it. Ambiguous wording stays available for manual confirmation. */
export function classifyQuestJournalClaim(raw: string, title: string): JournalClaim {
  const claim = classifyJournalClaim(raw);
  if (claim !== 'completed') return claim;
  const text = raw.toLowerCase().trim();
  if (/^(?:done|finished|completed)[.!]?$/.test(text) ||
      /^(?:i|we) (?:did|finished|completed) (?:it|this|that)(?:[.!]|$)/.test(text)) return 'completed';
  const stop = new Set(['complete', 'my', 'the', 'your', 'this', 'that', 'today', 'check', 'one', 'with', 'for', 'and', 'leave']);
  const words = (title.toLowerCase().match(/[a-z]{3,}/g) ?? []).filter(word => !stop.has(word));
  const tokens = new Set((text.match(/[a-z]{3,}/g) ?? []).flatMap(word => [word, ...(word.endsWith('ed') ? [word.slice(0, -2), word.slice(0, -1)] : [])]));
  const matching = words.filter(word => tokens.has(word));
  const explicitAction = /\b(did|finished|completed|reviewed|checked|cleaned|washed|prepared|called|paid|picked up|put away|went|made|took out|brushed|folded|recycled|took care of|handled)\b/.test(text);
  if (explicitAction && words.length > 0 && matching.length === words.length) return 'completed';
  return 'uncertain';
}

export type JournalCandidate = { id: string; title: string };

/** Match each explicit sentence to at most one active quest. Unscoped "done"
 * is intentionally excluded: unlike a quest-specific input it has no referent. */
export function matchJournalActivities(raw: string, candidates: readonly JournalCandidate[]): JournalCandidate[] {
  const matched = new Map<string, JournalCandidate>();
  const clauses = raw.replace(/\r/g, '').split(/[.!?;\n]+/).map(x => x.trim()).filter(Boolean);
  for (const clause of clauses) {
    if (/\b(yesterday|last night|last week|earlier this week)\b/i.test(clause)) continue;
    if (/^(?:done|finished|completed|(?:i|we) (?:did|finished|completed) (?:it|this|that))$/i.test(clause)) continue;
    const hits = candidates.filter(q => classifyQuestJournalClaim(clause, q.title) === 'completed');
    if (hits.length === 1) matched.set(hits[0].id, hits[0]);
  }
  return [...matched.values()];
}
