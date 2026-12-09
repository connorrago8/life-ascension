// Posted, classified purchase evidence only; candidates are not judgments.
export function detectPurchaseReviews(transactions, thresholdCents=30000) {
  if (!Number.isSafeInteger(thresholdCents)||thresholdCents<=0) throw new RangeError("Invalid threshold");
  const seen=new Set(), groups=new Map(), alerts=[];
  for (const t of transactions) {
    if (!t.id||seen.has(t.id)) throw new Error("Missing or duplicate transaction ID");
    seen.add(t.id);
    if (!Number.isSafeInteger(t.cents)||t.cents<=0) throw new RangeError("Invalid purchase amount");
    const ms=Date.parse(t.date+"T00:00:00Z");
    if (!Number.isFinite(ms)||new Date(ms).toISOString().slice(0,10)!==t.date) throw new RangeError("Invalid purchase date");
  }
  for (const t of [...transactions].sort((a,b)=>a.date.localeCompare(b.date)||a.id.localeCompare(b.id))) {
    if (t.posted!==true||t.classification!=="discretionary"||t.recurring===true) continue;
    if (t.cents>=thresholdCents) alerts.push({kind:"individual",ids:[t.id],cents:t.cents,date:t.date});
    if (!t.merchantId) continue;
    const g=(groups.get(t.merchantId)||[]).filter(x=>Date.parse(t.date)-Date.parse(x.date)<=6*86400000);
    const before=g.reduce((s,x)=>s+x.cents,0);
    g.push(t);groups.set(t.merchantId,g);
    if (before<thresholdCents&&before+t.cents>=thresholdCents&&g.length>1&&g.every(x=>x.cents<thresholdCents)) alerts.push({kind:"related_candidate",ids:g.map(x=>x.id),cents:before+t.cents,date:t.date});
  }
  return alerts;
}
