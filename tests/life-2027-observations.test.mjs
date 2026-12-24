import test from 'node:test';
import assert from 'node:assert/strict';
import {weeklyObservations} from '../lib/life2027/observations.ts';
const fact={kind:'learning',status:'reported',when:'today',title:'played Connections'};
test('two journals on one day produce one observed puzzle day',()=>{
 const rows=[{entryId:'a',day:'2027-01-04',facts:[fact]},{entryId:'b',day:'2027-01-04',facts:[fact]},{entryId:'c',day:'2027-01-05',facts:[fact]}];
 assert.deepEqual(weeklyObservations([...rows,rows[0]],'2027-01-04','2027-01-10'),{nytDays:2,reviewedEntries:3,dates:['2027-01-04','2027-01-05']});
});
test('planned, prior and unspecified events, non-NYT learning and outside week are not evidence',()=>{
 const rows=[{entryId:'a',day:'2027-01-04',facts:[{...fact,when:'prior'},{...fact,when:'unspecified'},{...fact,status:'intention'},{...fact,title:'played Jeopardy'}]},{entryId:'b',day:'2027-01-11',facts:[fact]}];
 assert.deepEqual(weeklyObservations(rows,'2027-01-04','2027-01-10'),{nytDays:null,reviewedEntries:1,dates:[]});
 assert.equal(weeklyObservations([],'2027-01-04','2027-01-10').reviewedEntries,null);
});
