import {evaluateQuietDays} from "./quiet-days.mjs";
import {evaluateBudget} from "./budget-guardian.mjs";
import {evaluatePayday,evaluateDeadline} from "./payday-deadlines.mjs";
import {evaluateReserve} from "./reserve.mjs";
// Server caller must authenticate the owner and reconcile evidence before use.
export function evaluateTreasury(input) {
 const {funding,quiet,budget,payday,reserve,deadlines=[]}=input;
 if(funding?.complete!==true)return {status:"unknown",quests:[]};
 const amounts=[funding.availableCents,funding.reserveRecoveryCents,...deadlines.map(d=>d.earmarkedCents)];
 if(!amounts.every(v=>Number.isSafeInteger(v)&&v>=0))throw new RangeError("Invalid funding");
 if(new Set(deadlines.map(d=>d.id)).size!==deadlines.length||deadlines.some(d=>typeof d.id!=="string"||!d.id))throw new Error("Invalid deadline identity");
 const committed=amounts.slice(1).reduce((a,b)=>a+b,0);
 if(!Number.isSafeInteger(committed)||committed>funding.availableCents)return {status:"funding_conflict",quests:[{key:"funding-review",title:"Review Treasury funding"}]};
 const results={quiet:quiet?evaluateQuietDays(quiet):null,budget:budget?evaluateBudget(budget):null,payday:payday?evaluatePayday(payday):null,reserve:reserve?evaluateReserve(reserve):null,deadlines:deadlines.map(d=>({id:d.id,...evaluateDeadline(d)}))};
 const candidates=[];
 const add=(key,title,priority)=>candidates.push({key,title,priority});
 if(results.reserve?.zone==="protection")add("reserve-review","Review reserve recovery",100);
 if(results.deadlines.some(d=>d.status==="evaluated"&&!d.paid&&d.shortfallCents>0&&d.days<=30))add("deadline-review","Review upcoming debt deadline",95);
 if(results.payday?.status==="evaluated"&&!results.payday.reviewComplete)add("payday-review","Review paycheck allocation",80);
 if(results.deadlines.some(d=>d.status==="evaluated"&&!d.paid&&d.shortfallCents>0&&d.days>30&&d.days<=90))add("deadline-review","Prepare for debt deadline",70);
 if(results.budget?.reviewNeeded)add("budget-review","Review monthly budget",60);
 if(results.quiet?.status==="evaluated"&&results.quiet.recoveryOffered&&!results.quiet.main)add("quiet-recovery","Review Quiet Days recovery",40);
 return {status:"evaluated",results,quests:candidates.sort((a,b)=>b.priority-a.priority).slice(0,2).map(({key,title})=>({key,title}))};
}
