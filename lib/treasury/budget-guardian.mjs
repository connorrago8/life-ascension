// Evaluate a closed monthly budget from reconciled integer-cent evidence.
export function evaluateBudget({spentCents,targetCents,complete,closed,approvedExceptionCents=0}) {
  if (complete!==true || closed!==true) return {status:"unknown"};
  if (![spentCents,targetCents,approvedExceptionCents].every(v=>Number.isSafeInteger(v)&&v>=0) || targetCents===0 || !Number.isSafeInteger(targetCents+approvedExceptionCents)) throw new RangeError("Invalid budget evidence");
  const varianceCents=spentCents-targetCents;
  return {status:"evaluated",varianceCents,withinTarget:varianceCents<=0,
    controlledException:varianceCents>0&&varianceCents<=approvedExceptionCents,
    reviewNeeded:varianceCents>approvedExceptionCents};
}
