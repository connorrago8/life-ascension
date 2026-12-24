'use client';
import { useEffect, useState } from 'react';
import { dailyPlan, checkpoint, PILLARS, nytTarget, type Shift } from '../../lib/life2027/roadmap';
import { gameDayParts, weekStart } from '../../lib/questStreak';
import { supabase } from '../../lib/supabase';
import { weeklyObservations, type ObservedProgress } from '../../lib/life2027/observations';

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
  const [observed,setObserved]=useState<ObservedProgress|null>(null);
  useEffect(()=>{
    let active=true;
    const refresh=async()=>{
      try {
        if(preview||today<day||day>'2027-03-31')return;
        const client=supabase();
        const {data:auth,error}=await client.auth.getUser();
        if(error||!auth.user){if(active)setObserved(null);return;}
        const start=weekStart(day);
        const entries=await client.from('journal_entries').select('id,game_day').eq('owner_id',auth.user.id).gte('game_day',start).lte('game_day',day);
        if(entries.error)throw Error('Journal unavailable');
        const dates=new Map((entries.data??[]).map(e=>[String(e.id),String(e.game_day)]));
        if(!dates.size){if(active)setObserved(null);return;}
        const reviews=await client.from('journal_fact_reviews').select('entry_id,facts').eq('owner_id',auth.user.id).in('entry_id',[...dates.keys()]);
        if(reviews.error)throw Error('Reviews unavailable');
        if(active)setObserved(weeklyObservations((reviews.data??[]).map(r=>({entryId:String(r.entry_id),day:dates.get(String(r.entry_id))??'',facts:r.facts})),start,day));
      }catch{if(active)setObserved(null);}
    };
    void refresh();
    const onFocus=()=>{if(document.visibilityState==='visible')void refresh();};
    window.addEventListener('focus',onFocus);document.addEventListener('visibilitychange',onFocus);
    return()=>{active=false;window.removeEventListener('focus',onFocus);document.removeEventListener('visibilitychange',onFocus);};
  },[day,today,preview]);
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
    <section aria-label="Observed progress this week">
      <h3>Observed progress this week</h3>
      <p>NYT Games · {observed?.nytDays??'Not reported'} / {nytTarget(day)} days</p>
      {observed?.nytDays!=null&&<progress aria-label="Reported NYT Games days" value={Math.min(observed.nytDays,nytTarget(day))} max={nytTarget(day)} style={{width:'100%'}}/>}
      <p className="muted">Confirmed journal reviews: {observed?.reviewedEntries??'Not reported'}. Counts reflect confirmed observations, not missed days.</p>
    </section>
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
