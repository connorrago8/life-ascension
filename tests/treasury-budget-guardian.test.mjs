import test from "node:test";
import assert from "node:assert/strict";
import {evaluateBudget} from "../lib/treasury/budget-guardian.mjs";
const base={targetCents:300000,complete:true,closed:true};
test("exact target qualifies",()=>assert.equal(evaluateBudget({...base,spentCents:300000}).withinTarget,true));
test("approved exception is not target success",()=>{const r=evaluateBudget({...base,spentCents:340000,approvedExceptionCents:40000});assert.equal(r.withinTarget,false);assert.equal(r.controlledException,true);assert.equal(r.reviewNeeded,false)});
test("unfunded variance needs review",()=>assert.equal(evaluateBudget({...base,spentCents:340001,approvedExceptionCents:40000}).reviewNeeded,true));
test("open or incomplete periods cannot qualify",()=>{assert.equal(evaluateBudget({...base,spentCents:0,closed:false}).status,"unknown");assert.equal(evaluateBudget({...base,spentCents:0,complete:false}).status,"unknown")});
test("invalid monetary evidence rejected",()=>assert.throws(()=>evaluateBudget({...base,spentCents:-1}),RangeError));
