import test from "node:test";
import assert from "node:assert/strict";
import {apply,progress,startDay} from "./lib/v2/planner.ts";
import {inventory} from "./lib/v2/inventory.ts";

const date="2026-12-16";
const owner={uid:"A",activePair:"p",archivedPairs:["old"],deleting:false};
const row=(collection,id,data={})=>({pairId:"p",collection,id,data:{ownerId:"A",date,...data}});
const rows=[
 row("days","A_"+date,{committedAt:1,originalIds:["t"],totalCount:1,doneCount:1}),
 row("commitments","A_"+date,{originals:[{id:"t",title:"private text"}]}),
 row("tasks","t",{status:"done"}),row("taskTitles","t",{title:"private text"})
];
const next=(day,action)=>apply(day,"A",date,day.revision,action);
const add={kind:"add",id:"a",title:"Arrays"};
test("Solo preserves original wording and separates extras",()=>{
 let day=next(startDay("A",date),add);
 assert.equal(day.tasks[0].titleVisible,false);
 day=next(day,{kind:"commit"});
 day=next(day,{kind:"edit",id:"a",title:"Hashing"});
 day=next(day,{...add,id:"b"});
 day=next(day,{kind:"tick",id:"b",done:true});
 assert.equal(day.originals[0].title,"Arrays");
 assert.deepEqual(progress(day),{totalCount:1,doneCount:0,extraDone:1});
 day=next(day,{kind:"tick",id:"a",done:true});
 assert.equal(progress(day).doneCount,1);
 assert.equal(progress(next(day,{kind:"tick",id:"a",done:false})).doneCount,0);
 assert.throws(()=>next(day,{kind:"commit"}));
});
test("reject invalid, foreign, stale and closed-day actions",()=>{
 const day=startDay("A",date);
 assert.throws(()=>startDay("A","2026-02-30"));
 assert.throws(()=>next(day,{kind:"commit"}));
 assert.throws(()=>apply(day,"B",date,0,add));
 assert.throws(()=>apply(day,"A",date,1,add));
 assert.throws(()=>apply(day,"A","2026-12-17",0,add));
 assert.throws(()=>next(next(day,add),add));
 assert.equal(day.tasks.length,0);
});
test("stable private inventory excludes other owners, unrelated pairs and content",()=>{
 const result=inventory(owner,[...rows,row("tasks","b",{ownerId:"B"}),{...rows[0],pairId:"other"}]);
 assert.equal(result.state,"checked");
 assert.equal(result.entries.length,4);
 assert.deepEqual(result,inventory(owner,[...rows].reverse()));
 assert.ok(!JSON.stringify(result).includes("private text"));
});
test("deletion wins over backfill",()=>{
 assert.equal(inventory({...owner,deleting:true},rows).entries.length,0);
});
test("same-day re-pairing never overwrites archived IDs",()=>{
 const r=inventory(owner,[...rows,...rows.map(x=>({...x,pairId:"old"}))]);
 assert.deepEqual(r.issues,["overlapping-days"]);
 assert.equal(new Set(r.entries.map(e=>e.destination)).size,8);
 assert.equal(r.entries.filter(e=>e.archived).length,4);
});
test("broken references, lost titles and mismatched scores need review",()=>{
 assert.ok(inventory(owner,rows.slice(0,3)).issues.includes("missing-private-title"));
 assert.ok(inventory(owner,rows.slice(0,1)).issues.includes("invalid-commitment"));
 assert.ok(inventory(owner,[...rows,row("backlog","lost")]).issues.includes("broken-backlog"));
 assert.ok(inventory(owner,rows.map(r=>r.collection==="tasks"?row("tasks","t",{status:"missed"}):r)).issues.includes("score-mismatch"));
});

import {answer, totals} from "./lib/v2/feedback.ts";

test("pilot check-ins validate choices and count each submitted mode", () => {
  assert.equal(answer("Other", "Waiting for a reply", 1), null);
  assert.equal(answer("Yes", ["Something else"], 2), null);
  const rows = [1,2,3,5].map(size => answer("Partly", "Different schedules", size));
  const summary = totals(rows);
  assert.deepEqual(summary.modes.map(r => r.count), [1,1,2]);
  assert.equal(summary.outcomes.find(r => r.label === "Partly").count, 4);
  assert.equal(summary.barriers.find(r => r.label === "Different schedules").count, 4);
  assert.equal(totals([]).responses, 0);
});

import {studyWindow, summarize} from "./lib/v2/study.ts";

test("activity study excludes partial windows and separates Solo starters", () => {
  const day = 86400000;
  assert.equal(studyWindow(0, day - 1).first, true);
  assert.equal(studyWindow(0, day).first, false);
  assert.equal(studyWindow(0, 7 * day).seventh, true);
  assert.equal(studyWindow(0, 8 * day).seventh, false);
  const report = summarize([{start: 0, task: true, solo: true, returned: true},
    {start: 0}, {start: day}, {start: day * 8}], day * 8);
  assert.deepEqual(report.slice(-3).map(m => [m.count,m.total]), [[1,3],[1,2],[1,1]]);
});

import {medianMatchHours} from "./lib/v2/study.ts";
test("request conversion separates channels and excludes unmatched users from the median", () => {
  const rows = [{start:0,inviteSent:2,inviteAccepted:1,firstMatchHours:6},
    {start:0,discoverSent:1,firstMatchHours:2},{start:0}];
  assert.deepEqual(summarize(rows,0).slice(0,2).map(r=>[r.count,r.total]),[[1,2],[0,1]]);
  assert.equal(medianMatchHours(rows),4);
  assert.equal(medianMatchHours([]),null);
});
