import test from 'node:test';
import assert from 'node:assert/strict';
import {simulate,eligibleAchievements} from '../lib/life2027/progression.ts';
test('verified existing cap versus brief; no XP writes',()=>{
 const d={normalQuests:3,izzyXp:[5,10,20],coupleQuest:true};
 const r=simulate(Array.from({length:90},()=>d));
 assert.equal(r.existing,3228);assert.equal(r.brief,10710);assert.equal(r.izzy,4050);
 const y=simulate(Array.from({length:365},()=>d));
 assert.equal(y.existing,13128);assert.equal(y.brief,143810);assert.equal(y.izzy,16425);
});
test('missed day resets model fire; lights out increases separately',()=>{
 const r=simulate([{normalQuests:2,lightsOut:true},{normalQuests:0},{normalQuests:2,lightsOut:true}]);
 assert.equal(r.existing,50);assert.equal(r.brief,50);
});
test('confirmed outcome only, not estimate, unknown or effort',()=>{
 const e={id:'a',metric:'consecutive-pushups',value:30,date:'2027-03-01'};
 assert.deepEqual(eligibleAchievements([{...e,status:'estimated'}]),[]);
 assert.deepEqual(eligibleAchievements([{...e,status:'unknown'}]),[]);
 assert.deepEqual(eligibleAchievements([{...e,status:'confirmed',value:29}]),[]);
 assert.deepEqual(eligibleAchievements([{...e,status:'confirmed'}]),[{achievementId:'strength-30',evidenceId:'a',unlock:'Workout area upgrade',privateByDefault:true}]);
});
