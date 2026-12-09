// Pure Treasury evidence evaluator. No persistence, XP, or payment side effects.
export function evaluateQuietDays({days, startDate, tier = 2, consecutiveMisses = 0}) {
  const thresholds = [[2,4000],[2,2500],[3,2500],[3,1500]];
  if (!Number.isInteger(tier) || tier < 1 || tier > 4) throw new RangeError("Invalid tier");
  if (!Number.isInteger(consecutiveMisses) || consecutiveMisses < 0) throw new RangeError("Invalid misses");
  const start = Date.parse(startDate + "T00:00:00Z");
  if (!Number.isFinite(start) || new Date(start).toISOString().slice(0,10) !== startDate) throw new RangeError("Invalid start date");
  const expected = Array.from({length:7}, (_,i)=>new Date(start+i*86400000).toISOString().slice(0,10));
  const byDate = new Map();
  for (const day of days) {
    if (!expected.includes(day.date) || byDate.has(day.date)) return {status:"unknown", reason:"invalid_or_duplicate_day"};
    byDate.set(day.date,day);
  }
  if (expected.some(date => {
    const d=byDate.get(date);
    return !d || d.complete !== true || !Number.isSafeInteger(d.flexCents) || d.flexCents < 0;
  })) return {status:"unknown",reason:"incomplete_evidence"};
  const [required,cap] = thresholds[tier-1];
  const count = days.filter(d=>d.flexCents<=cap).length;
  const main = count>=required;
  const recoveryOffered = consecutiveMisses>=2;
  return {status:"evaluated",tier,qualifyingDays:count,main,recoveryOffered,
    recovery:recoveryOffered && !main && days.some(d=>d.flexCents<=4000)};
}
