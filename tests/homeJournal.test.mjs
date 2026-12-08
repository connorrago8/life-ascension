import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { matchJournalActivities } from '../lib/specialists/journalClaim.ts';
const read = path => readFileSync(new URL('../'+path, import.meta.url),'utf8');

test('journal identifies completed tasks, not intentions, third-person actions, or uncertain claims', () => {
  const options = [{id:'a',title:'Fold laundry'},{id:'b',title:'Brush teeth'},{id:'c',title:'Clean kitchen'}];
  assert.deepEqual(matchJournalActivities('I folded the laundry. I brushed my teeth. I need to clean the kitchen.',options).map(x=>x.id),['a','b']);
  assert.deepEqual(matchJournalActivities("I didn't clean the kitchen. She folded laundry. Maybe I brushed my teeth.",options),[]);
});

test('daily journal never transmits the raw entry and completes only after selection', () => {
  const ui=read('components/home/DailyJournal.tsx');
  assert.match(ui,/matchJournalActivities\(entry/);
  assert.match(ui,/rpc\('journal_quest_options'\)/);
  assert.match(ui,/if \(!q.checked\)/);
  assert.match(ui,/rpc\('complete_journal_quest', \{ p_quest_id: q.quest_id, p_due_date: q.due_date \}\)/);
  assert.match(ui,/quest_completion_confirmed/);
  const sql=read('supabase/migrations/202612080020_home_journal.sql');
  assert.match(sql,/q.owner_id=c.owner/);
  assert.match(sql,/q.fixed_reveal is not true/);
  assert.match(sql,/q.target_amount is null/);
  assert.match(sql,/q.domain <> 'finance'/);
  assert.match(sql,/not p_journal_early_weekly or q.fixed_reveal is true/);
  assert.match(sql,/revoke all on function public\._set_quest_instance_status_v2\(uuid,text,boolean\) from public, anon, authenticated, service_role/);
});
