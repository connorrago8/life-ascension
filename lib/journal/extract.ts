import { parseMealText } from '../nutrition/parseFood.ts';
import type { DraftMeal, ParseContext } from '../nutrition/types.ts';
import { nutritionToday } from '../nutrition/dates.ts';
import { shiftDate } from '../ascension/dates.ts';

export type JournalFactKind = 'completion' | 'meal' | 'exercise' | 'relationship' | 'work' | 'learning' | 'wellbeing' | 'spending' | 'followup';
export type JournalFact = {
  id: string;
  kind: JournalFactKind;
  title: string;
  /** Exact clause (not a generated claim). Work facts intentionally omit details. */
  evidence: string | null;
  status: 'reported' | 'needs_confirmation' | 'intention';
  /** Relative period is never silently credited to today's quests. */
  when: 'today' | 'prior' | 'future' | 'unspecified';
  quantity?: number;
  unit?: string;
  mealDrafts?: DraftMeal[];
};
export type ExtractionContext = ParseContext & { partnerName?: string | null };

const NUMBER = '(?:[0-9]+(?:\\.[0-9]+)?|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|fifteen|twenty|thirty)';
const NEG = /\b(?:not|never|didn['’]?t|don['’]?t|haven['’]?t|wasn['’]?t|couldn['’]?t|forgot|skipped|missed|failed|without)\b/i;
const HEDGE = /\b(?:maybe|probably|might|perhaps|if|wish|almost|tried to|wanted to|supposed to|thought about|considered)\b/i;
const FUTURE = /^(?:need to|have to|had to|has to|will|should|must|plan(?:ning)? to|am going to|gonna|want to|remember to|still need to|still have to)\b/i;
const LEAD = /^(?:(?:today|yesterday|last night|last week|this morning|this afternoon|this evening|tonight|tomorrow|also|then|actually|after work|before work)[, ]+)+/i;
const ACTION = '(?:brushed|flossed|showered|did|went|worked out|lifted|stretched|walked|ran|practiced|played|ate|had|drank|got|ordered|bought|called|texted|visited|watched|spent|finished|completed|cleaned|folded|washed|took|read|learned|slept|felt|paid|need to|have to|will|should|plan to|still need to|didn[’\']t|did not|never|forgot|skipped)';
const BREAK = new RegExp('(?:,\\s*|\\s+(?:and|but|then|also)\\s+)(?=(?:i\\b|we\\b|(?:my partner|he|she)\\b|[A-Z][a-z]+\\s+(?:went|ate|did|had|played|called|worked|cleaned|cooked)\\b|'+ACTION+'\\b))','i');
const MEAL_WORDS = /\b(?:breakfast|lunch|dinner|snack|mcmuffins?|wings?|potato wedges|fries|taquitos?|flautas?|eggs?|coffee|red bull|water|pizza|sandwich|chicken|burger|salad|protein shake|burrito|pasta|food|meal)\b/i;
const numWords: Record<string, number> = { one:1,two:2,three:3,four:4,five:5,six:6,seven:7,eight:8,nine:9,ten:10,eleven:11,twelve:12,fifteen:15,twenty:20,thirty:30 };
const toNum = (value: string) => numWords[value.toLowerCase()] ?? Number(value);
const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 80);
const dateOf = (text: string): JournalFact['when'] => /\b(?:tomorrow|next week)\b/i.test(text) ? 'future' : /\b(?:yesterday|last night|last week|last month|days ago)\b/i.test(text) ? 'prior' : /\b(?:today|this morning|this afternoon|this evening|tonight)\b/i.test(text) ? 'today' : 'unspecified';

/**
 * Read-only, deterministic journal fact extraction. A reported fact is not a quest claim.
 * All drafts stay unconfirmed. No database calls, XP, or partner credit are performed.
 * Unsupported or ambiguous language remains in the original journal rather than guessed.
 */
export function extractJournalFacts(raw: string, ctx: ExtractionContext): JournalFact[] {
  const out: JournalFact[] = [];
  const normalized = raw.replace(/[’‘]/g, "'").replace(/\r/g, '');
  for (const sentence of normalized.split(/(?<=[!?;\n])\s*|(?<!\d)\.(?!\d)\s*/)) {
    if (!sentence.trim() || /\?\s*$/.test(sentence) || /\b(?:said|told me|quoted)\b/i.test(sentence)) continue;
    // A later correction that retracts eating must not become a consumed meal.
    const mealRetracted = /\b(?:didn'?t|did not|never)\s+(?:actually\s+)?eat\b/i.test(sentence);
    let owner: 'self' | 'other' = 'self';
    let inheritedWhen: JournalFact['when'] = 'unspecified';
    let blockedCarry = false;
    for (const part of sentence.split(BREAK)) {
      const evidence = part.trim().replace(/[.!;]+$/g,'');
      if (!evidence) continue;
      let body = evidence.replace(LEAD,'');
      const explicitlySelf = /^(?:i|we)\s+/i.test(body);
      if (explicitlySelf) { owner = 'self'; blockedCarry = false; body = body.replace(/^(?:i|we)\s+/i,'').replace(LEAD,''); }
      else if (!new RegExp('^'+ACTION+'\\b|^felt\\b','i').test(body)) { owner = 'other'; continue; }
      if (owner === 'other') continue;
      const ownWhen = dateOf(evidence);
      if (ownWhen !== 'unspecified') inheritedWhen = ownWhen;
      const when = ownWhen === 'unspecified' ? inheritedWhen : ownWhen;
      if (NEG.test(body) || HEDGE.test(body)) { blockedCarry = true; continue; }
      if (blockedCarry && !explicitlySelf) continue;
      const add = (kind: JournalFactKind, title: string, extra: Partial<JournalFact> = {}) => {
        const id = [kind, slug(title), when, out.length].join(':');
        out.push({id,kind,title,evidence,status:'reported',when,...extra});
      };
      const intention = body.match(FUTURE);
      if (intention) { blockedCarry = true; const title=body.slice(intention[0].length).trim(); if(title) add('followup',title,{status:'intention',when:when==='prior'?'unspecified':'future'}); continue; }
      if (when === 'future') { blockedCarry = true; continue; }
      if (/\b(?:brushed|flossed)\s+(?:my |our )?teeth\b/i.test(body) && /^(?:brushed|flossed)\b/i.test(body)) { add('completion', /^flossed/i.test(body)?'Flossed teeth':'Brushed teeth'); continue; }
      if (/^showered\b/i.test(body)) { add('completion','Showered'); continue; }
      if (/^(?:cleaned|washed|folded|took out)\b/i.test(body) && /\b(?:bathroom|kitchen|apartment|house|dishes|laundry|trash|garbage)\b/i.test(body)) { add('completion',body); continue; }
      const push = body.match(new RegExp('^did\\s+('+NUMBER+')\\s+push[ -]?ups?\\b','i'));
      if (push) { add('exercise','Push-ups',{quantity:toNum(push[1]),unit:'reps'}); continue; }
      if (/^(?:worked out|lifted|went to (?:the )?gym|stretched|walked|ran|practiced golf|played golf)\b/i.test(body)) { add('exercise',body); continue; }
      const meal = body.match(/^(ate|had|drank|got|ordered|bought)\s+(.+)$/i);
      if (meal && (MEAL_WORDS.test(meal[2]) || /^(?:ate|drank)$/i.test(meal[1]))) {
        if (mealRetracted || /\b(?:to eat later|for tomorrow|for (?:izzy|my partner|the kids)|for someone else)\b/i.test(body)) continue;
        const consumed = /^(?:ate|had|drank)$/i.test(meal[1]);
        // An unspecified older date is not silently assigned to today.
        const precisePrior = /\b(?:yesterday|last night)\b/i.test(sentence);
        const canDate = when !== 'prior' || precisePrior;
        const drafts = canDate ? parseMealText(meal[2].replace(/(\d+)\s*[-–]\s*(\d+)\s*(?:fl\s*)?oz/gi,'$1 or $2 oz'),ctx).meals
          .filter(m=>m.kind==='log'||m.kind==='recall')
          .map(m=>precisePrior ? {...m,diaryDate:shiftDate(nutritionToday(ctx.now),-1)} : m) : [];
        // Preserve the existing nutrition draft format and unknown amounts; no second nutrition table.
        add('meal',meal[2],{status:consumed&&canDate?'reported':'needs_confirmation',mealDrafts:drafts}); continue;
      }
      if (/^(?:called|texted|visited)\b/i.test(body) || /^(?:watched|spent|went|had|played)\b.*\b(?:with|together)\b/i.test(body)) {
        // No attribution of partner activity or XP; this is the narrator's reported connection.
        add('relationship',body); continue;
      }
      const work = body.match(new RegExp('^(?:finished|completed|did)\\s+('+NUMBER+')?\\s*(?:prior authorizations?|pas)\\b','i'));
      if (work) { add('work','Prior authorizations completed',{evidence:null,quantity:work[1]?toNum(work[1]):undefined,unit:'count'}); continue; }
      if (/^(?:played|completed|solved)\s+(?:nyt games?|connections|wordle|strands|mini crossword|jeopardy|trivia)\b/i.test(body)) { add('learning',body); continue; }
      if (/^(?:read|learned)\b/i.test(body)) { add('learning',body); continue; }
      if (/^(?:felt|slept)\b/i.test(body)) { add('wellbeing',body); continue; }
      if (/^(?:spent|paid)\s+\$?\d/i.test(body)) { add('spending',body); continue; }
    }
  }
  return out;
}
