// Actual category-board render and click paths, isolated fixture accounts; no hosted DB.
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { chromium } from 'playwright';
import { createServer } from 'node:http';
const root = process.cwd();
const fake = `
import {gameDayParts,weekStart} from './lib/questStreak';
import {shiftDate} from './lib/ascension/dates';
const today=gameDayParts(new Date()).date, week=weekStart(today);
const izzy=new URLSearchParams(location.search).get('role')==='izzy';
const actor=izzy?'izzy':'connor';
const saved=JSON.parse(sessionStorage.getItem(actor+'-completed')||'[]');
const done=new Set(saved);
const commit=id=>{done.add(id);sessionStorage.setItem(actor+'-completed',JSON.stringify([...done]));};
const yesterday=shiftDate(today,-7);
const personal=[...(izzy?[]:[{id:'weekly',title:'Weekly fixture task',domain:'career',cadence:'weekly',active:true}]),
 {id:'assigned',title:'One-time partner assignment',domain:'relationships',cadence:'daily',active:true,companion_one_shot:true,scheduled_for:yesterday},
 {id:'old-assigned',title:'Old completed assignment',domain:'relationships',cadence:'daily',active:true,companion_one_shot:true,scheduled_for:shiftDate(today,-5)}];
const assignment={id:'assigned-instance',quest_id:'assigned',due_date:yesterday,owner_id:actor,status:'available'};
const row={id:'weekly-instance',quest_id:'weekly',due_date:week,owner_id:actor,status:'available'};
function from(table){
 let date=null,openOnly=false;
 const query={select(){return query},eq(k,v){if(k==='due_date')date=v;return query},in(k,v){if(k==='status')openOnly=true;return query},order(){return query},limit(){return query},maybeSingle(){return query},then(resolve,reject){
  let data=[];
  if(table==='quests')data=personal;
  // Deliberately conflicting parallel open query; period read is authoritative.
  if(table==='quest_instances'){
   if(!izzy&&(openOnly||date===week))data=[{...row,status:openOnly?'available':done.has(row.id)?'completed':'available'}];
   if((openOnly&&!done.has(assignment.id))||date===yesterday)data.push({...assignment,status:done.has(assignment.id)?'completed':'available'});
  }
  return Promise.resolve({data,error:null}).then(resolve,reject);
 }};return query
}
export function supabase(){return {from,auth:{getUser:async()=>({data:{user:{id:actor}},error:null})},rpc:async(name,args)=>{
 if(name==='couple_board')return {data:{gameDay:today,quests:[{id:'shared',title:'Shared fixture quest',cadence:'weekly',myDone:saved.includes('shared'),partnerDone:false}]},error:null};
 if(name==='ensure_quest_instance')throw Error('one-shot assignments must use their original instance');
 if(name==='set_quest_instance_status_v2'){commit(args.p_instance_id);return {data:{status:'completed',quest_completion_confirmed:true,xp_awarded:args.p_instance_id==='assigned-instance'?0:10,reward_status:args.p_instance_id==='assigned-instance'?'already_awarded':'awarded'},error:null}};
 if(name==='couple_quest_mark'){commit(args.p_quest);return {data:{awarded:false,period:week},error:null}};
 return {data:null,error:null};
}}}
`;
const bundle=await build({stdin:{contents:`import React from 'react';import{createRoot}from'react-dom/client';import{CategoryBoard}from'./components/ascension/CategoryBoard';createRoot(document.getElementById('root')).render(<CategoryBoard limit={null}/>);`,resolveDir:root,loader:'tsx'},bundle:true,write:false,format:'iife',jsx:'automatic',define:{'process.env.NODE_ENV':'"production"'},plugins:[{name:'fixtures',setup(b){
 b.onResolve({filter:/^next\/link$/},()=>({path:'link',namespace:'mock'}));
 b.onLoad({filter:/.*/,namespace:'mock'},()=>({contents:`import React from 'react';export default function Link({href,children,...props}){return <a {...props} href={href}>{children}</a>}`,loader:'tsx',resolveDir:root}));
 b.onLoad({filter:/[/\\]lib[/\\]supabase\.ts$/},()=>({contents:fake,loader:'tsx',resolveDir:root}));
 b.onLoad({filter:/[/\\]components[/\\]useCompanionRole\.ts$/},()=>({contents:`export function useCompanionRole(){return {status:'ready',mode:new URLSearchParams(location.search).get('role')==='izzy'?'companion':'adventurer'}}`,loader:'tsx',resolveDir:root}));
}}]});
const html='<!doctype html><html><head><meta name="viewport" content="width=device-width, initial-scale=1"></head><body><div id="root"></div><script>'+bundle.outputFiles[0].text.replaceAll('</script','<\\/script')+'</script></body></html>';
const server=createServer((req,res)=>{res.writeHead(200,{'Content-Type':'text/html'});res.end(html)});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const base='http://127.0.0.1:'+server.address().port;
const browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{}),args:['--no-sandbox']});
try{
 const page=await browser.newPage({viewport:{width:390,height:844}});
 await page.route('**/*',route=>route.request().url().startsWith(base)?route.continue():route.abort());
 await page.goto(base+'/?role=connor');
 const assigned=page.locator('li').filter({hasText:'One-time partner assignment'});
 await assigned.getByText(/Available through/).waitFor();
 await page.getByText('Available this week',{exact:true}).waitFor();
 await assigned.getByRole('button',{name:'Complete',exact:true}).click();
 await assigned.waitFor({state:'detached'});
 await page.getByRole('status').filter({hasText:'One-time partner assignment — complete. XP already recorded.'}).waitFor();
 assert.equal(await page.getByText('Old completed assignment',{exact:true}).count(),0);
 const weekly=page.locator('li').filter({hasText:'Weekly fixture task'});
 await weekly.getByRole('button',{name:'Complete',exact:true}).click();
 await weekly.waitFor({state:'detached'});
 await page.getByRole('status').filter({hasText:'Weekly fixture task — complete'}).waitFor();
 await page.reload();
 await page.getByText('Shared fixture quest',{exact:true}).waitFor();
 assert.equal(await assigned.count(),0,'Connor assignment stays gone after reload');
 assert.equal(await weekly.count(),0,'completed weekly stays gone after reload despite stale open read');
 const shared=page.locator('li').filter({hasText:'Shared fixture quest'});
 await shared.getByRole('button',{name:'Complete',exact:true}).click();
 await shared.waitFor({state:'detached'});
 await page.goto(base+'/?role=izzy');
 await shared.getByRole('button',{name:'Complete',exact:true}).waitFor();
 await assigned.getByRole('button',{name:'Complete',exact:true}).click();
 await assigned.waitFor({state:'detached'});
 assert.equal(await page.getByText('Old completed assignment',{exact:true}).count(),0);
 assert.equal(await weekly.count(),0,'Izzy has no Connor-only quest');
 await shared.getByRole('button',{name:'Complete',exact:true}).click();
 await shared.waitFor({state:'detached'});
 await page.reload();
 await page.waitForFunction(()=>sessionStorage.getItem('izzy-completed')?.includes('shared'));
 await page.waitForTimeout(150);
 assert.equal(await shared.count(),0,'Izzy completion persists after reload');
 assert.equal(await assigned.count(),0,'Izzy one-time assignment stays gone after reload');
 console.log('PASS category completion: one-time partner assignments, personal weekly and shared parts, stale reads, refresh, both accounts');
}finally{await browser.close();await new Promise(resolve=>server.close(resolve))}
