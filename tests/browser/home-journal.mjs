import assert from 'node:assert/strict';
import {build} from 'esbuild';
import {chromium} from 'playwright';
import {createServer} from 'node:http';
const root=process.cwd();
const fake=`
const actor=new URLSearchParams(location.search).get('role');
const rows=[{quest_id:'daily-'+actor,title:'Fold laundry',due_date:'2026-12-07',cadence:'daily'},{quest_id:'weekly-'+actor,title:'Clean kitchen',due_date:'2026-12-07',cadence:'weekly'}];
const db={entries:[],completions:[],assignments:[]};
window.calls=[];
const page=()=>({today:'2026-12-07',has_more:false,days:db.entries.length||db.completions.length||db.assignments.length?[{day:'2026-12-07',entries:db.entries,completions:db.completions,assignments:db.assignments}]:[]});
export function supabase(){return {auth:{getUser:async()=>({data:{user:{id:actor}},error:null})},rpc:async(name,args)=>{
 window.calls.push({name,args});
 if(name==='journal_quest_options')return {data:rows,error:null};
 if(name==='companion_state')return {data:{bond:{status:'active',partnerName:'Izzy'}},error:null};
 if(name==='journal_diary')return {data:page(),error:null};
 if(name==='journal_entry_save'){const e={id:'e'+(db.entries.length+1),body:args.p_body,created_at:new Date().toISOString(),edited_at:null};db.entries.push(e);return {data:{id:e.id,game_day:'2026-12-07'},error:null};}
 if(name==='journal_entry_complete_quest'){db.completions.push({entry_id:args.p_entry,quest_title:rows.find(r=>r.quest_id===args.p_quest_id).title,xp_awarded:10});return {data:{quest_completion_confirmed:true,xp_awarded:10,journal_recorded:true},error:null};}
 if(name==='journal_entry_assign_self'||name==='journal_entry_assign_partner'){db.assignments.push({entry_id:args.p_entry,kind:name.endsWith('self')?'self':'partner',title:args.p_title});return {data:{ok:true},error:null};}
 if(name==='journal_entry_delete'){db.entries=db.entries.filter(e=>e.id!==args.p_id);return {data:true,error:null};}
 return {data:null,error:null};
}}}
`;
const bundle=await build({stdin:{contents:`import React from 'react';import{createRoot}from'react-dom/client';import{DailyJournal}from'./components/home/DailyJournal';createRoot(document.getElementById('root')).render(<DailyJournal name="Player"/>);`,resolveDir:root,loader:'tsx'},bundle:true,write:false,format:'iife',jsx:'automatic',loader:{'.css':'empty'},define:{'process.env.NODE_ENV':'"production"'},plugins:[{name:'fixtures',setup(b){b.onLoad({filter:/[/\\]lib[/\\]supabase\.ts$/},()=>({contents:fake,loader:'tsx',resolveDir:root}));}}]});
const html='<!doctype html><html><head><meta name="viewport" content="width=device-width, initial-scale=1"></head><body><div id="root"></div><script>'+bundle.outputFiles[0].text.replaceAll('</script','<\\/script')+'</script></body></html>';
const server=createServer((_,res)=>{res.writeHead(200,{'Content-Type':'text/html'});res.end(html)});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port;
const browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{}),args:['--no-sandbox']});
try{
 for(const role of ['connor','izzy']){
  const p=await browser.newPage({viewport:{width:390,height:844}});
  await p.goto(base+'/?role='+role);
  await p.getByRole('textbox',{name:'Your journal entry'}).fill('I folded the laundry. I cleaned the kitchen. Tomorrow I need to call the bank. Izzy should book dinner.');
  await p.getByRole('button',{name:'Save & review →'}).click();
  await p.getByText('Complete these quests?').waitFor();
  const calls=name=>p.evaluate(n=>window.calls.filter(c=>c.name===n),name);
  assert.equal((await calls('journal_entry_save')).length,1);
  assert.equal((await calls('journal_entry_complete_quest')).length,0,'nothing completes before Apply');
  assert.equal((await calls('journal_entry_assign_self')).length+(await calls('journal_entry_assign_partner')).length,0,'nothing is created before Apply');
  assert.equal(await p.getByRole('checkbox',{name:'Add Call the bank'}).isChecked(),false);
  await p.getByRole('checkbox',{name:/Fold laundry/}).uncheck();
  await p.getByRole('checkbox',{name:'Add Call the bank'}).check();
  await p.getByRole('checkbox',{name:'Send Book dinner'}).check();
  await p.getByRole('button',{name:'Apply 3 choices'}).click();
  await p.getByRole('status').filter({hasText:'1 quest completed'}).waitFor();
  assert.deepEqual((await calls('journal_entry_complete_quest')).map(c=>c.args),[{p_entry:'e1',p_quest_id:'weekly-'+role,p_due_date:'2026-12-07'}]);
  assert.deepEqual((await calls('journal_entry_assign_self')).map(c=>[c.args.p_title,c.args.p_date]),[['Call the bank','2026-12-08']]);
  assert.deepEqual((await calls('journal_entry_assign_partner')).map(c=>[c.args.p_title,c.args.p_due]),[['Book dinner','2026-12-07']]);
  await p.getByRole('button',{name:'Done'}).click();
  await p.getByRole('textbox',{name:'Your journal entry'}).fill('Quiet evening, read a book.');
  await p.getByRole('button',{name:'Save & review →'}).click();
  await p.getByRole('button',{name:'Done'}).click();
  await p.getByRole('tab',{name:'Today'}).click();
  assert.equal(await p.locator('[data-stat=entries]').innerText(),'2');
  assert.equal(await p.locator('[data-stat=quests]').innerText(),'1');
  assert.equal(await p.locator('[data-stat=xp]').innerText(),'+10');
  assert.equal(await p.locator('[data-stat=assigned]').innerText(),'2');
  await p.getByRole('tab',{name:'Diary'}).click();
  assert.equal(await p.locator('.jd-entry').count(),2);
  await p.getByRole('button',{name:'Delete'}).first().click();
  await p.getByText('XP and quests already earned stay').waitFor();
  await p.getByRole('button',{name:'Tap again to delete'}).click();
  await p.waitForFunction(()=>document.querySelectorAll('.jd-entry').length===1);
  console.log('PASS journal review and selected completion: '+role);
  await p.close();
 }
}finally{await browser.close();await new Promise(r=>server.close(r))}
