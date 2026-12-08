import assert from 'node:assert/strict';
import {build} from 'esbuild';
import {chromium} from 'playwright';
import {createServer} from 'node:http';
const root=process.cwd();
const fake=`
const actor=new URLSearchParams(location.search).get('role');
const rows=[{quest_id:'daily-'+actor,title:'Fold laundry',due_date:'2026-12-07',cadence:'daily'},{quest_id:'weekly-'+actor,title:'Clean kitchen',due_date:'2026-12-07',cadence:'weekly'}];
window.calls=[];
export function supabase(){return {auth:{getUser:async()=>({data:{user:{id:actor}},error:null})},rpc:async(name,args)=>{
 window.calls.push({name,args});
 if(name==='journal_quest_options')return {data:rows,error:null};
 if(name==='complete_journal_quest')return {data:{quest_completion_confirmed:true,xp_awarded:10},error:null};
 return {data:null,error:null};
}}}
`;
const bundle=await build({stdin:{contents:`import React from 'react';import{createRoot}from'react-dom/client';import{DailyJournal}from'./components/home/DailyJournal';createRoot(document.getElementById('root')).render(<DailyJournal name="Player"/>);`,resolveDir:root,loader:'tsx'},bundle:true,write:false,format:'iife',jsx:'automatic',define:{'process.env.NODE_ENV':'"production"'},plugins:[{name:'fixtures',setup(b){b.onLoad({filter:/[/\\]lib[/\\]supabase\.ts$/},()=>({contents:fake,loader:'tsx',resolveDir:root}));}}]});
const html='<!doctype html><html><head><meta name="viewport" content="width=device-width, initial-scale=1"></head><body><div id="root"></div><script>'+bundle.outputFiles[0].text.replaceAll('</script','<\\/script')+'</script></body></html>';
const server=createServer((_,res)=>{res.writeHead(200,{'Content-Type':'text/html'});res.end(html)});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port;
const browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{}),args:['--no-sandbox']});
try{
 for(const role of ['connor','izzy']){
  const p=await browser.newPage({viewport:{width:390,height:844}});
  await p.goto(base+'/?role='+role);
  await p.getByRole('textbox',{name:'Your journal entry'}).fill('I folded the laundry. I cleaned the kitchen.');
  await p.getByRole('button',{name:'Review my day →'}).click();
  await p.getByRole('heading',{name:'Complete these tasks?'}).waitFor();
  assert.equal(await p.evaluate(()=>window.calls.filter(c=>c.name==='complete_journal_quest').length),0);
  await p.getByRole('checkbox',{name:/Fold laundry/}).uncheck();
  await p.getByRole('button',{name:'Complete 1 task'}).click();
  await p.getByRole('status').filter({hasText:'1 quest confirmed'}).waitFor();
  assert.deepEqual(await p.evaluate(()=>window.calls.filter(c=>c.name==='complete_journal_quest')), [{name:'complete_journal_quest',args:{p_quest_id:'weekly-'+role,p_due_date:'2026-12-07'}}]);
  assert.equal(await p.getByRole('checkbox',{name:/Clean kitchen/}).count(),0);
  console.log('PASS journal review and selected completion: '+role);
  await p.close();
 }
}finally{await browser.close();await new Promise(r=>server.close(r))}
