// Only finalized, consecutive weekly main outcomes qualify for promotion.
export function evaluateMastery({tier,masteryTier,weeks}) {
 if(![tier,masteryTier].every(v=>Number.isInteger(v)&&v>=1&&v<=4)||masteryTier<tier)throw new RangeError("Invalid progression");
 if(!Array.isArray(weeks)||weeks.length!==8)return {tier,masteryTier,promoted:false};
 const times=weeks.map(w=>Date.parse(w.startDate+"T00:00:00Z"));
 if(weeks.some((w,i)=>!Number.isFinite(times[i])||new Date(times[i]).toISOString().slice(0,10)!==w.startDate||w.finalized!==true||w.tier!==tier||typeof w.main!=="boolean"||(i>0&&times[i]-times[i-1]!==604800000)))return {tier,masteryTier,promoted:false};
 const promoted=tier<4&&weeks.filter(w=>w.main).length>=7;
 const next=tier+Number(promoted);
 return {tier:next,masteryTier:Math.max(masteryTier,next),promoted};
}
