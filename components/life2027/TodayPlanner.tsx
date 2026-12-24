'use client';
import { useState } from 'react';
import { dailyPlan, checkpoint, PILLARS, nytTarget, type Shift } from '../../lib/life2027/roadmap';
import { gameDayParts } from '../../lib/questStreak';

const shifts: Record<string,Shift|undefined> = {
  unknown:undefined, opener:{start:'8 AM',end:'5 PM',lunch:'1 PM'},
  closer:{start:'10 AM',end:'7 PM',lunch:'2 PM'}, long:{start:'9 AM',end:'7 PM',lunch:'2 PM'}, off:null,
};
/** A planning preview, not a claimed calendar integration or completion tracker. */
export function TodayPlanner({preview=false}:{preview?:boolean}) {
  const [choice,setChoice]=useState('unknown');
  const [recovery,setRecovery]=useState<'unknown'|'low'|'normal'>('unknown');
  const today=gameDayParts(new Date()).date;
  const day=today<'2027-01-01'?'2027-01-01':today;
  if(day>'2027-03-31')return null;
  const plan=dailyPlan({day,shift:shifts[choice],recovery});
  const next=checkpoint(day);
  return <section className="card" aria-label="2027 daily planning" style={{display:'grid',gap:'0.75rem'}}>
    <header><h2>Real life is the reward</h2><p className="muted">{today<day?'January preview · ':''}{day} · flexible plan</p></header>
    <p className="muted">Three priorities. No checklist and no automatic quest credit.</p>
    <label>Work schedule <select value={choice} onChange={e=>setChoice(e.target.value)} style={{display:'block',minHeight:44,width:'100%'}}>
      <option value="unknown">Not confirmed</option><option value="opener">8 AM – 5 PM</option><option value="closer">10 AM – 7 PM</option><option value="long">9 AM – 7 PM</option><option value="off">Day off</option>
    </select></label>
    <label>Energy / recovery <select value={recovery} onChange={e=>setRecovery(e.target.value as typeof recovery)} style={{display:'block',minHeight:44,width:'100%'}}>
      <option value="unknown">Not known</option><option value="normal">Normal</option><option value="low">Need recovery</option>
    </select></label>
    <ol>{plan.priorities.map(p=><li key={p}>{p}</li>)}</ol>
    <details><summary>Day blocks</summary>{plan.blocks.map(b=><p key={b.time}><strong>{b.time}</strong> · {b.action}</p>)}</details>
    <details><summary>Optional bonuses</summary>{plan.bonus.map(b=><p key={b}>{b}</p>)}</details>
    {plan.reviews.length>0&&<p>{plan.reviews.join(' · ')}</p>}
    {next&&<p className="muted">Next benchmark: {next}</p>}
    <details><summary>Eight pillars · Q1 targets</summary>
      {PILLARS.map(p=><details key={p.id}><summary>{p.label}</summary>
        <p>{p.objective}</p><p>Weekly: {p.weekly}</p><p>Monthly: {p.monthly}</p>
        {p.goals.map(g=><p key={g.id}>{g.label}: {g.id==='nyt'?nytTarget(day):g.target} {g.unit} / {g.period}</p>)}
        <p className="muted">Actuals not yet connected in this view. Outcome unlock: {p.unlock}.</p>
      </details>)}
    </details>
    {!preview&&<small className="muted">Schedule and recovery selections are for this preview only. Your original quest and journal history remain separate.</small>}
  </section>;
}
