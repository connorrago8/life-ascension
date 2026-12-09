// All amounts are integer cents. This evaluator never initiates payments.
export function evaluatePayday({paycheckCents, allocations, evidenceComplete, confirmed}) {
  if(evidenceComplete!==true) return {status:"unknown"};
  if(!Number.isSafeInteger(paycheckCents)||paycheckCents<=0) throw new RangeError("Invalid paycheck");
  const keys=["required","flex","savings","extraDebt","other"];
  if(!allocations||keys.some(k=>!Number.isSafeInteger(allocations[k])||allocations[k]<0)) throw new RangeError("Invalid allocation");
  const total=keys.reduce((s,k)=>s+allocations[k],0);
  if(!Number.isSafeInteger(total)) throw new RangeError("Allocation overflow");
  return {status:"evaluated",remainingCents:paycheckCents-total,overallocated:total>paycheckCents,reviewComplete:confirmed===true&&total<=paycheckCents};
}
export function evaluateDeadline({asOf,dueDate,balanceCents,earmarkedCents,complete}) {
  if(complete!==true)return {status:"unknown"};
  const parse=s=>{const t=Date.parse(s+"T00:00:00Z");if(!Number.isFinite(t)||new Date(t).toISOString().slice(0,10)!==s)throw new RangeError("Invalid date");return t};
  if(![balanceCents,earmarkedCents].every(v=>Number.isSafeInteger(v)&&v>=0))throw new RangeError("Invalid balance");
  const days=(parse(dueDate)-parse(asOf))/86400000;
  const gap=Math.max(0,balanceCents-earmarkedCents);
  return {status:"evaluated",days,shortfallCents:gap,paid:balanceCents===0,stage:balanceCents===0?"paid":days<0?"expired":days<=30?"urgent":days<=60?"review":days<=90?"prepare":"monitor"};
}
