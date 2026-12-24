/** Conservative read model for confirmed owner journal facts. No XP writes. */
export type ReviewedEntry = {entryId:string; day:string; facts:unknown};
export type ObservedProgress = {nytDays:number|null; reviewedEntries:number|null; dates:string[]};
/** Count distinct observed game days only. Repeated reports of a puzzle cannot inflate the total. */
export function weeklyObservations(entries:readonly ReviewedEntry[],start:string,end:string):ObservedProgress {
 const unique=new Map<string,ReviewedEntry>();
 for(const entry of entries)if(entry.day>=start&&entry.day<=end&&Array.isArray(entry.facts)&&entry.entryId)unique.set(entry.entryId,entry);
 const nyt=new Set<string>();
 for(const entry of unique.values()) {
  for(const fact of entry.facts as unknown[]) {
   if(!fact||typeof fact!=='object')continue;
   const f=fact as Record<string,unknown>;
   if(f.status!=='reported'||f.when!=='today'||f.kind!=='learning'||typeof f.title!=='string')continue;
   if(/\b(?:nyt games?|connections|wordle|strands|mini crossword)\b/i.test(f.title))nyt.add(entry.day);
  }
 }
 return {nytDays:nyt.size||null,reviewedEntries:unique.size||null,dates:[...nyt].sort()};
}
