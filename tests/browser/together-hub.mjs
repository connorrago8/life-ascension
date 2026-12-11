// Real page and child components with isolated, fictional fixture accounts.
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { chromium } from 'playwright';
import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
const root=process.cwd();
const fake=`
import {gameDayParts} from './lib/questStreak';
import {shiftDate} from './lib/ascension/dates';
const izzy=new URLSearchParams(location.search).get('role')==='izzy';
const user=izzy?'izzy':'connor', partner=izzy?'connor':'izzy';
const today=gameDayParts(new Date()).date;
const completed=new Set(JSON.parse(sessionStorage.getItem(user+'-hub')||'[]'));
const quests=Array.from({length:9},(_,i)=>({id:'q'+i,title:'Fixture task '+i,description:null,dueOn:i===0?shiftDate(today,-7):i===8?shiftDate(today,-8):today,status:i===7||completed.has('q'+i)?'completed':'accepted',cadence:'daily',fromUser:partner,toUser:user}));
function from(){const q={select(){return q},eq(){return q},maybeSingle(){return Promise.resolve({data:{izzy_seen_at:today,connor_tip_seen_at:today}})}};return q;}
export function supabase(){return {from,auth:{getUser:async()=>({data:{user:{id:user}},error:null})},rpc:async(name,args)=>{
 if(name==='companion_state')return {data:{userId:user,bond:{id:'bond',role:izzy?'companion':'inviter',status:'active',partnerName:partner},identity:{displayName:user,title:'Hero'},quests:quests.map(q=>({...q,status:completed.has(q.id)?'completed':q.status})),activities:[],tipsSeen:[]},error:null};
 if(name==='companion_complete_quest'){completed.add(args.p_quest);sessionStorage.setItem(user+'-hub',JSON.stringify([...completed]));return {data:{status:'completed',xp_awarded:10},error:null};}
 if(name==='couple_board')return {data:{quests:[],dates:[]},error:null};
 if(name==='couple_goals_board')return {data:{goals:[]},error:null};
 if(name==='companion_partner_wardrobe')return {data:{level:1,xp:0,xpForNext:15,items:[]},error:null};
 return {data:null,error:null};
}}}
`;
const bundle=await build({stdin:{contents:`import React from 'react';import{createRoot}from'react-dom/client';import Page from './app/(app)/companion/page';createRoot(document.getElementById('root')).render(<Page/>);`,resolveDir:root,loader:'tsx'},bundle:true,write:false,outdir:'out',format:'iife',jsx:'automatic',define:{'process.env.NODE_ENV':'"production"'},plugins:[{name:'fixtures',setup(b){
 b.onResolve({filter:/^next\/link$/},()=>({path:'link',namespace:'mock'}));
 b.onLoad({filter:/.*/,namespace:'mock'},()=>({contents:`import React from 'react';export default function Link({href,children,...props}){return <a {...props} href={href}>{children}</a>}`,loader:'tsx',resolveDir:root}));
 b.onLoad({filter:/[/\\]lib[/\\]supabase\.ts$/},()=>({contents:fake,loader:'tsx',resolveDir:root}));
}}]});
const js=bundle.outputFiles.find(f=>f.path.endsWith('.js')).text;
const css=readFileSync('app/style.css','utf8')+bundle.outputFiles.filter(f=>f.path.endsWith('.css')).map(f=>f.text).join('');
const html='<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><style>'+css+'</style></head><body><div id="root"></div><script>'+js.replaceAll('</script','<\\/script')+'</script></body></html>';
const server=createServer((_,res)=>{res.writeHead(200,{'Content-Type':'text/html'});res.end(html)});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port;
const browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{}),args:['--no-sandbox']});
try{
 for(const role of ['connor','izzy']){
  const page=await browser.newPage({viewport:{width:390,height:844}});
  await page.route('**/*',route=>route.request().url().startsWith(base)?route.continue():route.abort());
  await page.goto(base+'/?role='+role);
  const nav=page.getByRole('navigation',{name:'Together sections'});
  await nav.waitFor();
  assert.equal(await page.getByRole('heading',{name:'Together',exact:true}).isVisible(),true);
  const queue=page.getByRole('region',{name:'Companion quests'});
  assert.equal(await queue.locator('article:visible').count(),3);
  assert.equal(await page.getByRole('heading',{name:'Plan a date',exact:true}).isVisible(),false);
  assert.equal(await page.getByRole('heading',{name:'Goals',exact:true}).isVisible(),false);
  await queue.getByText('Expired (1)',{exact:true}).click();
  assert.equal(await queue.locator('article').filter({hasText:'Fixture task 8'}).getByRole('button',{name:'Complete'}).count(),0);
  await queue.getByText('Expired (1)',{exact:true}).click();
  await queue.getByRole('button',{name:'Show all 7 quests'}).click();
  assert.equal(await queue.locator('article:visible').count(),7);
  await queue.getByRole('button',{name:'Show fewer'}).click();
  await queue.locator('article').filter({hasText:'Fixture task 0'}).getByRole('button',{name:'Complete'}).click();
  await queue.getByText('Completed (2)',{exact:true}).waitFor();
  assert.equal(await queue.getByRole('heading',{name:'Fixture task 0',exact:true}).isVisible(),false);
  await nav.getByRole('button',{name:'Dates'}).click();
  await page.getByRole('heading',{name:'Plan a date',exact:true}).waitFor();
  assert.equal(await queue.isVisible(),false);
  assert.equal(await page.getByRole('heading',{name:'Pick a date idea'}).isVisible(),false);
  await page.getByText('Browse date ideas',{exact:true}).click();
  await page.getByRole('heading',{name:'Pick a date idea'}).waitFor();
  await page.locator('#date-night-note').fill('Fixture date draft');
  await nav.getByRole('button',{name:'Goals'}).click();
  await page.getByRole('heading',{name:'Goals',exact:true}).waitFor();
  assert.equal(await page.locator('#goal-template').isVisible(),false);
  await page.locator('summary').filter({hasText:'Start a goal'}).click();
  assert.equal(await page.locator('#goal-template').isVisible(),true);
  await nav.getByRole('button',{name:'Dates'}).click();
  assert.equal(await page.locator('#date-night-note').inputValue(),'Fixture date draft');
  await nav.getByRole('button',{name:'More'}).click();
  assert.equal(await page.getByRole('button',{name:'Revoke',exact:true}).isVisible(),false);
  assert.equal(await page.getByRole('button',{name:'Check in',exact:true}).isVisible(),true);
  await nav.getByRole('button',{name:/Quests/}).click();
  if(role==='izzy'){assert.equal(await page.locator('#send-quest').isVisible(),false);await page.locator('summary').filter({hasText:'Send Connor a quest'}).click();assert.equal(await page.locator('#send-quest').isVisible(),true);}
  await page.setViewportSize({width:320,height:720});
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  console.log('PASS compact Together navigation, drafts, completion and mobile overflow: '+role);
  await page.close();
 }
}finally{await browser.close();await new Promise(r=>server.close(r))}
