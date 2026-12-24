'use client';

import { useEffect, useRef, useState } from 'react';
import { extractJournalFacts, type JournalFact, type ExtractionContext } from '../../lib/journal/extract';
import { parseMealText } from '../../lib/nutrition/parseFood';
import { supabase } from '../../lib/supabase';

const displayKind: Record<JournalFact['kind'],string> = {
  completion:'Routine',meal:'Nutrition',exercise:'Fitness',relationship:'Connection',work:'Work',
  learning:'Learning',wellbeing:'Wellbeing',spending:'Spending',followup:'Open item'
};
const rpcItem = (item: NonNullable<JournalFact['mealDrafts']>[number]['items'][number]) => ({
  name:item.name,quantity:item.quantity,unit:item.unit,calories:item.calories,protein_g:item.proteinG,
  carbs_g:item.carbsG,fat_g:item.fatG,fiber_g:item.fiberG,fluid_oz:item.fluidOz,
  source:item.source,confidence:item.confidence,fdc_id:item.fdcId,fdc_description:item.fdcDescription,assumption:item.assumption,
});

/** Review user-reported evidence without awarding XP or rewriting the original entry. */
export function JournalFactReview({entryId,text,today}:{entryId:string;text:string;today:string}) {
  const [facts,setFacts]=useState<JournalFact[]>([]);
  const [state,setState]=useState<'loading'|'ready'|'saved'|'error'>('loading');
  const [message,setMessage]=useState('');
  const [busy,setBusy]=useState(false);
  const account=useRef<string|null>(null);
  const busyRef=useRef(false);
  const context=useRef<ExtractionContext>({now:new Date()});
  useEffect(()=>{
    let active=true;
    setState('loading');
    void (async()=>{
      try {
        const client=supabase();
        const {data:auth,error:authError}=await client.auth.getUser();
        if(!auth.user||authError)throw Error('Sign in to review');
        const uid=auth.user.id;
        const [review,aliases,saved,items,portions]=await Promise.all([
          client.from('journal_fact_reviews').select('facts').eq('entry_id',entryId).eq('owner_id',uid).maybeSingle(),
          client.from('nutrition_aliases').select('alias,saved_meal_id').eq('owner_id',uid),
          client.from('saved_meals').select('id,name').eq('owner_id',uid),
          client.from('saved_meal_items').select('saved_meal_id,position,name,quantity,unit,calories,protein_g,carbs_g,fat_g,fiber_g,fluid_oz').eq('owner_id',uid),
          client.from('nutrition_portion_memory').select('*').eq('owner_id',uid)
        ]);
        if(!active)return;
        if(review.error)throw Error('Review storage unavailable');
        account.current=uid;
        if(review.data){setState('saved');return;}
        const n=(v:unknown)=>v==null?null:Number(v);
        // Use the owner's saved meals and portions. Never substitute a different person's usual meal.
        context.current={now:new Date(today+'T12:00:00-06:00'), memory:(aliases.data??[]).flatMap(a=>{
          const meal=(saved.data??[]).find(s=>s.id===a.saved_meal_id);
          if(!meal)return [];
          return [{alias:String(a.alias),name:String(meal.name),items:(items.data??[]).filter(i=>i.saved_meal_id===meal.id)
            .sort((a,b)=>Number(a.position)-Number(b.position)).map(i=>({
              name:String(i.name),quantity:Number(i.quantity),unit:String(i.unit),calories:n(i.calories),proteinG:n(i.protein_g),
              carbsG:n(i.carbs_g),fatG:n(i.fat_g),fiberG:n(i.fiber_g),fluidOz:n(i.fluid_oz)}))}];
        }),portions:(portions.data??[]).map(p=>({foodKey:String(p.food_key),quantity:Number(p.quantity),unit:String(p.unit),
          calories:Number(p.calories),proteinG:Number(p.protein_g),carbsG:Number(p.carbs_g),fatG:Number(p.fat_g),fiberG:n(p.fiber_g),fluidOz:n(p.fluid_oz)}))};
        setFacts(extractJournalFacts(text,context.current));
        setState('ready');
        if(aliases.error||saved.error||items.error||portions.error)setMessage('Saved food preferences could not all load; estimates may need correction.');
      }catch{if(active){setState('error');setMessage('Review could not load. Your original journal is saved.');}}
    })();
    return()=>{active=false;};
  },[entryId,text,today]);
  const change=(id:string,patch:Partial<JournalFact>)=>setFacts(old=>old.map(f=>f.id===id?{...f,...patch}:f));
  function edit(f:JournalFact,title:string){
    const patch:Partial<JournalFact>={title};
    if(f.kind==='meal'){
      patch.mealDrafts=f.when==='prior'&&!f.mealDrafts?.length?[]:parseMealText(title,context.current).meals.filter(m=>m.kind==='log'||m.kind==='recall').map(m=>({
        ...m,diaryDate:f.mealDrafts?.[0]?.diaryDate??m.diaryDate
      }));
      patch.status='needs_confirmation';
    }
    change(f.id,patch);
  }
  async function save(){
    if(busyRef.current||facts.some(f=>f.status==='needs_confirmation'||!f.title.trim()))return;
    busyRef.current=true;setBusy(true);setMessage('');
    try{
      const client=supabase();
      const {data:auth,error:authError}=await client.auth.getUser();
      if(authError||!auth.user||auth.user.id!==account.current)throw Error('Account changed');
      const {error}=await client.rpc('journal_confirm_facts',{p_entry:entryId,p_facts:facts.map(f=>({
        id:f.id,kind:f.kind,title:f.title.slice(0,300),status:f.status,when:f.when,quantity:f.quantity,unit:f.unit,
        meals:f.kind==='meal'?(f.mealDrafts??[]).filter(m=>m.items.length).map(m=>({diary_date:m.diaryDate,meal_label:m.mealLabel,items:m.items.map(rpcItem)})):[],
      }))});
      if(error)throw Error(error.message);
      setState('saved');
    }catch{setMessage('Review was not confirmed. Retry; your original journal is unchanged.');}
    finally{busyRef.current=false;setBusy(false);}
  }
  if(state==='loading')return <p role="status">Reading reported facts…</p>;
  if(state==='saved')return <p role="status">Journal facts confirmed. Meals with estimates are in your nutrition diary. No XP was awarded here.</p>;
  if(state==='error')return <p role="status">{message}</p>;
  return <section className="jd-group" aria-label="Reported journal facts">
    <h3>Based on your journal, I found these accomplishments.</h3>
    <p className="muted">Correct anything you need to. This saves private facts and food, not XP. Avoid patient details.</p>
    {facts.map(f=><div className="jd-plan" key={f.id}>
      <p><strong>{f.title}</strong> · {displayKind[f.kind]}{f.when==='prior'?' · prior day':''}</p>
      <details><summary>Edit or remove</summary><label>Correct description
        <input className="field jd-plan-title" aria-label={'Edit '+f.title} disabled={busy} maxLength={300} value={f.title} onChange={e=>edit(f,e.target.value)}/>
      </label>
      {f.quantity!=null&&<label>Amount <input type="number" min={0} className="field" disabled={busy} value={f.quantity} onChange={e=>change(f.id,{quantity:Number(e.target.value)})}/></label>}
      <button type="button" className="btn ghost" disabled={busy} onClick={()=>setFacts(old=>old.filter(x=>x.id!==f.id))}>Remove</button>
      </details>
      {f.mealDrafts?.flatMap(m=>m.items).map((i,k)=><small className="muted" key={k}>{i.name}: {i.calories==null?'unknown calories':`est. ${i.calories} kcal`} · {i.proteinG==null?'unknown protein':`est. ${i.proteinG} g protein`} </small>)}
      {f.status==='needs_confirmation'&&<button type="button" className="btn ghost" disabled={busy||!f.mealDrafts?.length} onClick={()=>change(f.id,{status:'reported'})}>I ate this</button>}
      {f.status==='needs_confirmation'&&!f.mealDrafts?.length&&<small className="muted">Date or meal unclear. Remove this from the review; original journal stays saved.</small>}
    </div>)}
    {facts.length===0&&<p>No clear facts found. Your journal is still saved.</p>}
    {message&&<p role="status">{message}</p>}
    <button className="btn" type="button" disabled={busy||!facts.length||facts.some(f=>f.status==='needs_confirmation'||!f.title.trim())} onClick={()=>void save()}>{busy?'Confirming…':'Confirm journal summary'}</button>
  </section>;
}
