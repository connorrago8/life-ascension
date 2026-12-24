import assert from 'node:assert/strict';
import test from 'node:test';
import { extractJournalFacts } from '../lib/journal/extract.ts';
const ctx={now:new Date('2027-01-10T23:00:00Z'),partnerName:'Izzy'};
const extract=text=>extractJournalFacts(text,ctx);
const example="I brushed my teeth this morning, did ten push-ups, got McDonald's for breakfast, had six wings and potato wedges for lunch, finished two prior authorizations, called Dad, played Connections and watched a movie with Izzy.";
test('founder example: separates actions, meals, work, learning and relationships',()=>{
 const f=extract(example);
 assert.deepEqual(f.map(x=>x.kind),['completion','exercise','meal','meal','work','relationship','learning','relationship']);
 assert.equal(f[1].quantity,10);
 assert.equal(f[2].status,'needs_confirmation');
 assert.equal(f[3].status,'reported');
 assert.equal(f[4].quantity,2);
 assert.equal(f[4].evidence,null);
 assert.ok(f[3].mealDrafts[0].items.some(x=>/wing/i.test(x.name)&&x.calories===540));
 assert.equal(new Set(f.map(x=>x.id)).size,f.length);
});
test('future, negation, hedges and questions do not become completed facts',()=>{
 assert.deepEqual(extract("I didn't brush my teeth. I might do ten push-ups. Did I play Wordle?"),[]);
 assert.deepEqual(extract('I need to brush my teeth and play Wordle.').map(x=>x.kind),['followup']);
 assert.deepEqual(extract('I will eat wings tomorrow.').map(x=>x.status),['intention']);
});
test('only self statements and shared experiences are reported',()=>{
 assert.deepEqual(extract('Izzy went to the gym and did ten push-ups. I called Dad.').map(x=>x.kind),['relationship']);
 assert.equal(extract('We watched a movie with Izzy.')[0].kind,'relationship');
});
test('food corrections and purchases are not consumed meals',()=>{
 assert.deepEqual(extract('I got wings but did not eat them.'),[]);
 assert.equal(extract('I ordered wings.')[0].status,'needs_confirmation');
 assert.deepEqual(extract('I bought wings for tomorrow.'),[]);
});
test('prior facts retain period and no implicit credit for today',()=>{
 const f=extract('Yesterday I did ten push-ups and called Dad.');
 assert.ok(f.every(x=>x.when==='prior'));
});
test('shared existing nutrition parser handles saved usual meal and unknowns',()=>{
 const memory=[{alias:'lunch',name:'Usual lunch',items:[{name:'wings',quantity:6,unit:'piece',calories:540,proteinG:48,carbsG:0,fatG:36,fiberG:null,fluidOz:null}]}];
 const f=extractJournalFacts('I had my usual lunch.',{...ctx,memory});
 assert.equal(f[0].mealDrafts[0].items[0].calories,540);
 assert.ok(extract('I had some mysterious food for lunch.')[0].mealDrafts[0].items.some(x=>x.calories===null));
});
test('no partner credit, guessed calories, XP or persistence fields',()=>{
 const f=extract(example);
 assert.ok(f.every(x=>!('xp' in x)&&!('questId' in x)&&!('ownerId' in x)));
 assert.deepEqual(extractJournalFacts(example,ctx),f);
});
test('prior meals get the correct date; vague prior weeks require confirmation',()=>{
 const yesterday=extract('Yesterday I ate six wings for lunch.')[0];
 assert.equal(yesterday.mealDrafts[0].diaryDate,'2027-01-09');
 const old=extract('Last week I ate wings.')[0];
 assert.equal(old.status,'needs_confirmation');
 assert.deepEqual(old.mealDrafts,[]);
});
test('everyday foods reuse generic estimates and drink ounces are not cans',()=>{
 const food=extract('I ate two sausage McMuffins for breakfast. I drank 8-12 oz Red Bull. I ate six wings and small potato wedges and two taquitos for lunch.');
 assert.equal(food[0].mealDrafts[0].items[0].calories,800);
 assert.ok(food[1].mealDrafts[0].items[0].calories>120&&food[1].mealDrafts[0].items[0].calories<145);
 assert.equal(food[2].mealDrafts[0].items.length,3);
 assert.ok(food[2].mealDrafts[0].items.every(x=>x.calories!=null));
});
