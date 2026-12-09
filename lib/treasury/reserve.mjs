// Reserve evidence must already exclude committed funds.
export function evaluateReserve({availableCents,complete,recoveryPerPaycheckCents}) {
  if(complete!==true)return {status:"unknown"};
  if(![availableCents,recoveryPerPaycheckCents].every(v=>Number.isSafeInteger(v)&&v>=0))throw new RangeError("Invalid reserve evidence");
  const zone=availableCents<800000?"protection":availableCents<1000000?"flexibility":availableCents<1200000?"comfort":"opportunity";
  const gap=Math.max(0,1000000-availableCents);
  return {status:"evaluated",zone,gapCents:gap,paychecksToTarget:gap===0?0:recoveryPerPaycheckCents===0?null:Math.ceil(gap/recoveryPerPaycheckCents)};
}
