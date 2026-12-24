import { streakXp } from '../questStreak.ts';
/** Offline comparison only; this module has no XP or achievement award authority. */
export type SimulationDay = { normalQuests:number; lightsOut?:boolean; izzyXp?:readonly (5|10|20)[]; coupleQuest?:boolean };
export function simulate(days:readonly SimulationDay[]) {
 let fire=0, nights=0, existing=0, brief=0, izzy=0;
 const series:{day:number;existing:number;brief:number;izzy:number}[]=[];
 for(const [i,d] of days.entries()) {
  const n=Math.max(0,Math.floor(d.normalQuests));
  for(let q=0;q<n;q++) {
   existing+=streakXp(10,fire,q===0);
   brief+=q===0?10:Math.floor((10*(10+fire)+5)/10);
  }
  if(d.lightsOut){const xp=5+Math.min(nights,5); existing+=xp;brief+=xp;nights++;}
  else nights=0;
  for(const xp of d.izzyXp??[])izzy+=xp;
  if(d.coupleQuest)izzy+=10;
  // Simplified scenario: ordinary qualifying completions only. Actual shield and
  // source-specific rules remain server authoritative.
  fire=n>0?fire+1:0;
  series.push({day:i+1,existing,brief,izzy});
 }
 return {existing,brief,izzy,series};
}
export type OutcomeEvidence={id:string;metric:string;value:number;status:'confirmed'|'estimated'|'unknown';date:string};
export type Achievement={id:string;metric:string;target:number;label:string;unlock:string};
export const ACHIEVEMENTS:readonly Achievement[]=[
 {id:'strength-30',metric:'consecutive-pushups',target:30,label:'30 consecutive push-ups',unlock:'Workout area upgrade'},
 {id:'shared-classes',metric:'shared-classes-count',target:3,label:'Three mutually agreed workout classes',unlock:'Shared workout keepsake'},
 {id:'debt-payoff',metric:'accounts-paid-off',target:1,label:'Credit card paid off',unlock:'Private treasury recognition'},
 {id:'workflow-result',metric:'workflow-improvements',target:1,label:'Operational improvement completed',unlock:'Original pharmacy award'},
 {id:'home-project',metric:'home-projects',target:1,label:'Meaningful home project',unlock:'Room decoration'},
 {id:'flowers',metric:'flowers-given',target:1,label:'Thoughtful flowers',unlock:'Flowers on the table'},
];
// Evidence must be a confirmed outcome measurement, not an intention or an XP receipt.
// Counts are already-deduplicated aggregate measures. No automatic sharing or XP.
export function eligibleAchievements(evidence:readonly OutcomeEvidence[],definitions=ACHIEVEMENTS) {
 return definitions.flatMap(a=>{
  const match=evidence.filter(e=>e.metric===a.metric&&e.status==='confirmed'&&Number.isFinite(e.value)&&e.value>=a.target&&e.id.trim())
   .sort((a,b)=>b.date.localeCompare(a.date))[0];
  return match?[{achievementId:a.id,evidenceId:match.id,unlock:a.unlock,privateByDefault:true as const}]:[];
 });
}
