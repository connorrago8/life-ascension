/** Planning only: no XP, no inferred completion, no connected-data claims. */
export const CHECKPOINTS = ['2027-01-01','2027-01-22','2027-02-12','2027-03-05','2027-03-26','2027-03-31'] as const;
export type PillarId = 'treasury'|'strength'|'vitality'|'companionship'|'charisma'|'leadership'|'intellect'|'discipline';
export type Goal = { id:string; label:string; target:number; unit:string; period:'week'|'month'|'quarter'; direction?:'lower'|'higher'; private?:boolean };
export type Pillar = { id:PillarId; label:string; objective:string; weekly:string; monthly:string; daily:string; unlock:string; goals:Goal[] };
export const PILLARS: readonly Pillar[] = [
  {id:'treasury',label:'Treasury · Finances',objective:'Reduce card debt while preserving cash reserves.',weekly:'Review confirmed balances and gambling-free spending.',monthly:'Review flexible spending, reserve and debt.',daily:'Notice spending; review obligations when due.',unlock:'Private treasury milestone',goals:[
    {id:'financial-review',label:'Financial reviews',target:1,unit:'review',period:'week',private:true},
    {id:'card-payoffs',label:'Card payoffs (OnePay and Southwest)',target:2,unit:'accounts',period:'quarter',private:true}]},
  {id:'strength',label:'Strength · Fitness',objective:'Build upper-body strength, mobility and sustainable exercise.',weekly:'Three strength sessions when recovery allows; private physique check.',monthly:'Waist measurement and shared workout class.',daily:'Start with five comfortable push-ups; stretch or rest as needed.',unlock:'Workout area upgrade',goals:[
    {id:'pushups',label:'Consecutive push-ups',target:30,unit:'reps',period:'quarter'},{id:'workouts',label:'Strength sessions',target:36,unit:'sessions',period:'quarter'},{id:'stretch',label:'Stretch sessions',target:60,unit:'sessions',period:'quarter'},{id:'classes',label:'Shared workout classes',target:3,unit:'classes',period:'quarter'},{id:'physique',label:'Private physique check',target:1,unit:'check',period:'week',private:true},{id:'waist',label:'Waist measurement',target:1,unit:'check',period:'month',private:true}]},
  {id:'vitality',label:'Vitality · Health',objective:'Develop sustainable health routines and arrange needed care.',weekly:'Review sleep, recovery, nutrition and cannabis-use trends without judgment.',monthly:'Dental, ADHD and hair evaluation follow-up; private hair comparison.',daily:'Morning and bedtime brushing, flossing, journal meals and recovery.',unlock:'Restful room decoration',goals:[
    {id:'brush',label:'Morning/evening brushing',target:14,unit:'sessions',period:'week',private:true},{id:'floss',label:'Flossing',target:7,unit:'days',period:'week',private:true},{id:'journal',label:'Morning/evening journals',target:14,unit:'entries',period:'week',private:true},{id:'hair',label:'Private hair comparison',target:1,unit:'check',period:'month',private:true}]},
  {id:'companionship',label:'Companionship · Izzy',objective:'Make time for mutually wanted connection and thoughtful gestures.',weekly:'Offer an intentional date and unhurried quality time.',monthly:'Flowers, relationship conversation, optional workout class.',daily:'Look for an opportunity to connect, not an obligation.',unlock:'Flowers and date keepsake',goals:[
    {id:'dates',label:'Intentional dates',target:13,unit:'dates',period:'quarter'},{id:'quality',label:'Quality-time evenings',target:26,unit:'evenings',period:'quarter'},{id:'flowers',label:'Flowers',target:3,unit:'gestures',period:'quarter'},{id:'couple-review',label:'Relationship conversations',target:3,unit:'conversations',period:'quarter'}]},
  {id:'charisma',label:'Charisma · Family & friends',objective:'Maintain meaningful contact with parents, siblings and friends.',weekly:'Two family contacts and one friend check-in.',monthly:'Aim for two social outings; consider dinner or golf.',daily:'Reach out when there is an opportunity.',unlock:'Framed memory',goals:[
    {id:'family',label:'Family contacts',target:2,unit:'contacts',period:'week'},{id:'friend',label:'Friend check-ins',target:1,unit:'contact',period:'week'},{id:'social',label:'Social outings',target:6,unit:'outings',period:'quarter'}]},
  {id:'leadership',label:'Leadership · Pharmacy',objective:'Improve workflow, delegation and protected personal time.',weekly:'Review non-confidential backlog trend, patient experience, coaching and overtime.',monthly:'Review one measurable workflow improvement.',daily:'Identify one meaningful management priority on shift.',unlock:'Original pharmacy recognition',goals:[
    {id:'leadership-review',label:'Operational reviews',target:1,unit:'review',period:'week',private:true},{id:'workflow',label:'Workflow improvements',target:3,unit:'improvements',period:'quarter',private:true}]},
  {id:'intellect',label:'Intellect · Learning',objective:'Stay mentally engaged with games, trivia and learning.',weekly:'NYT Games on planned days; trivia once; short learning session.',monthly:'Increase NYT frequency from four to five to seven days a week.',daily:'A puzzle or short learning break when enjoyable.',unlock:'Study accessory',goals:[
    {id:'nyt',label:'NYT Games',target:4,unit:'days',period:'week'},{id:'trivia',label:'Trivia / Jeopardy',target:1,unit:'session',period:'week'},{id:'learning',label:'Learning sessions',target:1,unit:'session',period:'week'}]},
  {id:'discipline',label:'Discipline · Personal life',objective:'Keep a manageable home, grooming and personal hobbies.',weekly:'Apartment reset, laundry, bathroom and golf or another hobby.',monthly:'Declutter and clean the car.',daily:'Choose one manageable household or personal action.',unlock:'Room decoration',goals:[
    {id:'reset',label:'Apartment reset',target:1,unit:'reset',period:'week'},{id:'declutter',label:'Decluttering project',target:1,unit:'project',period:'month'},{id:'car',label:'Car cleaning',target:1,unit:'clean',period:'month'}]}
];
export function nytTarget(day:string):number {
  return day.slice(0,7)==='2027-01'?4:day.slice(0,7)==='2027-02'?5:7;
}
export function checkpoint(day:string) { return CHECKPOINTS.find(d=>d>=day)??null; }
export function progress(actual:number|null, target:number, direction:'lower'|'higher'='higher', baseline?:number):number|null {
  if(actual===null || !Number.isFinite(actual)||!Number.isFinite(target))return null;
  if(direction==='lower' && (baseline===undefined||baseline<=target))return null;
  if(direction==='higher'&&target<=0)return null;
  return Math.max(0,Math.min(1,direction==='lower'?(baseline!-actual)/(baseline!-target):actual/target));
}
export type Shift = {start:string;end:string;lunch:string}|null;
export type PlanningInput = { day:string; shift?:Shift; recovery?:'low'|'normal'|'unknown'; appointments?:readonly string[]; due?:readonly string[]; unfinished?:readonly string[]; opportunity?:string; workoutPlanned?:boolean };
export type DailyPlan = { blocks:{time:string;action:string}[]; priorities:string[]; bonus:string[]; reviews:string[]; scheduleKnown:boolean };
export function dailyPlan(input:PlanningInput):DailyPlan {
  const {day,shift}=input;
  const low=input.recovery==='low';
  const priorities=[...(input.appointments??[]),...(input.due??[]),...(input.unfinished??[]),
    shift?'Choose one management outcome':shift===null?'Handle one home or personal responsibility':'Confirm today’s work schedule',
    low?'Make time for recovery':input.workoutPlanned?'Strength workout if recovered':'Five comfortable push-ups or gentle movement',
    input.opportunity??'Check in with someone you care about'];
  const reviews:string[]=[];
  const date=new Date(day+'T12:00:00Z');
  if(date.getUTCDay()===0)reviews.push('Sunday review: finances, eight pillars, household and coming week');
  if(date.getUTCDay()===5)reviews.push('Optional private weekly physique and strength check');
  const next=new Date(date);next.setUTCDate(next.getUTCDate()+1);
  if(next.getUTCMonth()!==date.getUTCMonth())reviews.push('Monthly review: balances, waist, hair, flowers, connection and home');
  if(CHECKPOINTS.some(d=>d===day))reviews.push(day==='2027-03-31'?'Quarterly review':day==='2027-01-01'?'Record Q1 baseline':'Three-week benchmark review');
  if(day==='2027-02-14')reviews.push('Valentine’s Day');
  if(day==='2027-02-23')reviews.push('Izzy’s birthday');
  return {scheduleKnown:shift!==undefined,priorities:[...new Set(priorities)].slice(0,3),bonus:['Make eggs or prepare a meal together if convenient','NYT Games or trivia','Stretch or take a relaxed walk'],reviews,blocks:[
    {time:shift?'Before '+shift.start:'Morning',action:'Brush teeth, optional five comfortable push-ups, morning journal while safely parked or at home.'},
    {time:shift?.start??'Start of day',action:shift?'Choose one meaningful work outcome.':shift===null?'Start one personal priority.':'Check your shift and appointments.'},
    {time:shift?.lunch??'Lunch',action:'Take a break; mention food and drinks in your journal.'},
    {time:shift?.end??'End of day',action:shift?'Wrap up and carry forward unfinished responsibilities.':'Review what actually happened.'},
    {time:'Evening',action:low?'Recovery and unhurried connection.':'Workout if planned, dinner and connection.'},
    {time:'Before bed',action:'Evening journal when safely parked or at home; oral hygiene.'}
  ]};
}
export type DebtBenchmark={date:string;target:number;actual:number|null};
/** Confirmed actuals remain unknown until supplied; no interpolated claims. */
export function debtBenchmarks(targets:readonly {date:string;target:number}[],actuals:Readonly<Record<string,number>>):DebtBenchmark[]{
 return targets.map(({date,target})=>({date,target,actual:Number.isFinite(actuals[date])?actuals[date]:null}));
}
