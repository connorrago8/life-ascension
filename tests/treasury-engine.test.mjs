import test from "node:test";
import assert from "node:assert/strict";
import {evaluateTreasury} from "../lib/treasury/engine.mjs";
const funding={complete:true,availableCents:100000,reserveRecoveryCents:30000};
const deadline={id:"synthetic",asOf:"2027-01-01",dueDate:"2027-01-20",balanceCents:90000,earmarkedCents:70000,complete:true};
test("reserve and debt cannot spend the same funding",()=>assert.equal(evaluateTreasury({funding,deadlines:[{...deadline,earmarkedCents:70001}]}).status,"funding_conflict"));
test("missing funding evidence produces no quests",()=>assert.deepEqual(evaluateTreasury({funding:{complete:false}}),{status:"unknown",quests:[]}));
test("prioritize two generic quests without exposing financial details",()=>{const r=evaluateTreasury({funding,deadlines:[deadline],reserve:{availableCents:700000,complete:true,recoveryPerPaycheckCents:30000},budget:{spentCents:400000,targetCents:300000,complete:true,closed:true}});assert.deepEqual(r.quests,[{key:"reserve-review",title:"Review reserve recovery"},{key:"deadline-review",title:"Review upcoming debt deadline"}])});
test("duplicate deadline identity rejected",()=>assert.throws(()=>evaluateTreasury({funding,deadlines:[deadline,deadline]})));
