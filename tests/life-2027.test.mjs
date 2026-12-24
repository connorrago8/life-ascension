import test from 'node:test';
import assert from 'node:assert/strict';
import { PILLARS, CHECKPOINTS, nytTarget, checkpoint, progress, dailyPlan, debtBenchmarks } from '../lib/life2027/roadmap.ts';
test('eight distinct pillars with weekly monthly daily actions and unlocks',()=>{
  assert.equal(new Set(PILLARS.map(p=>p.id)).size,8);
  for(const p of PILLARS) assert.ok(p.weekly&&p.monthly&&p.daily&&p.unlock&&p.goals.length);
});
test('all six agreed Q1 reviews',()=>{assert.deepEqual(CHECKPOINTS,['2027-01-01','2027-01-22','2027-02-12','2027-03-05','2027-03-26','2027-03-31']);assert.equal(checkpoint('2027-02-13'),'2027-03-05');assert.equal(checkpoint('2027-04-01'),null)});
test('NYT cadence four, five, seven',()=>assert.deepEqual(['2027-01-21','2027-02-01','2027-03-01'].map(nytTarget),[4,5,7]));
test('unknown is not zero; progress uses direction and baseline',()=>{assert.equal(progress(null,30),null);assert.equal(progress(15,30),.5);assert.equal(progress(90,80,'lower',100),.5);assert.equal(progress(90,80,'lower'),null)});
test('opener lunch and closer lunch, no invented shift',()=>{for(const shift of [{start:'8 AM',end:'5 PM',lunch:'1 PM'},{start:'10 AM',end:'7 PM',lunch:'2 PM'}])assert.equal(dailyPlan({day:'2027-01-04',shift}).blocks[2].time,shift.lunch);assert.equal(dailyPlan({day:'2027-01-04'}).scheduleKnown,false);assert.equal(dailyPlan({day:'2027-01-04',shift:null}).scheduleKnown,true)});
test('priority limit, low recovery, unfinished work and appointments',()=>{const p=dailyPlan({day:'2027-01-04',shift:null,recovery:'low',appointments:['Appointment'],due:['Due bill'],unfinished:['Call friend'],workoutPlanned:true});assert.deepEqual(p.priorities,['Appointment','Due bill','Call friend']);assert.match(p.blocks[4].action,/Recovery/)});
test('weekly, monthly, special dates and quarterly reviews preserved',()=>{assert.ok(dailyPlan({day:'2027-01-31'}).reviews.some(s=>s.startsWith('Sunday')));assert.ok(dailyPlan({day:'2027-01-31'}).reviews.some(s=>s.startsWith('Monthly')));assert.ok(dailyPlan({day:'2027-02-23'}).reviews.includes('Izzy’s birthday'));assert.ok(dailyPlan({day:'2027-03-31'}).reviews.includes('Quarterly review'))});
test('private debt forecast accepts confirmed data and configurable targets',()=>{const targets=[{date:'2027-01-01',target:34015},{date:'2027-03-31',target:28556}];assert.deepEqual(debtBenchmarks(targets,{'2027-01-01':35000}),[{date:'2027-01-01',target:34015,actual:35000},{date:'2027-03-31',target:28556,actual:null}]);});
