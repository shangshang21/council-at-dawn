import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {makeArchiveRecord,createArchiveTransport} from './council-archive.js';
import {visibleCouncil} from '../src/council-textures.js';
import {archiveActing,ACTOR_ROLES,ARCHIVE_FACES} from '../src/archive-acting.js';
const meetings=JSON.parse(readFileSync(new URL('./meetings.json',import.meta.url)));
globalThis.fetch=()=>{throw new Error('unexpected network')};
globalThis.WebSocket=class{constructor(){throw Error('unexpected WebSocket')}};
test('archival records: all 10 public synthetic cases, exact causal sequence, no execution, provenance, no future leakage',()=>{
 assert.equal(meetings.length,10);
 assert(meetings.every(m=>m.kind==='synthetic'));
 for(const m of meetings){
  const r=makeArchiveRecord(m);
  assert.deepEqual(r.events.map(e=>e.seq),r.events.map((_,i)=>i+1));
  assert.equal(r.result.outcome,m.final_outcome);
  assert.equal(r.result.orders,0);assert.equal(r.result.fills,0);
  assert.equal(r.result.executionCalled,false);assert.equal(r.result.virtualOrderCreated,false);assert.equal(r.result.balance,null);
  const codes=r.events.map(e=>e.code);
  assert(codes.indexOf('ARCHIVE_A_INDEPENDENT')<codes.indexOf('ARCHIVE_B_INDEPENDENT'));
  assert(codes.indexOf('ARCHIVE_B_INDEPENDENT')<codes.indexOf('ARCHIVE_A_QUESTION'));
  assert(codes.indexOf('ARCHIVE_A_QUESTION')<codes.indexOf('ARCHIVE_B_REPLY'));
  assert(codes.indexOf('ARCHIVE_B_QUESTION')<codes.indexOf('ARCHIVE_A_REPLY'));
  assert(codes.indexOf('ARCHIVE_DECISION')<codes.indexOf('ARCHIVE_FUTURE'));
  assert(codes.indexOf('ARCHIVE_FUTURE')<codes.indexOf('ARCHIVE_A_REFLECTION'));
  assert.equal(codes.at(-1),m.final_outcome);
  assert.deepEqual(r.market.candles,[]);assert.equal(r.market.bid,null);assert.equal(r.market.ask,null);
  assert.equal(r.market.change1d,null);assert.equal(r.market.move24,null);
  if(m.kind==='historical'){
   assert.equal(r.market.price,m.snapshot.price);assert.equal(r.market.utc,m.snapshot.utc);
   assert.match(r.market.source,/Binance Vision/);assert.equal(r.result.outcome,'HOLD');
  }else assert.equal(r.market.price,null);
  if(m.final_outcome==='HOLD')assert.equal(r.result.validation.length,0);
  if(m.final_outcome==='STOPPED'){assert.equal(r.result.validation.length,3);assert(!r.events.some(e=>e.layer===4));}
  const before=r.events.slice(0,codes.indexOf('ARCHIVE_A_QUESTION')+1);
  const v=visibleCouncil({...r,events:before,result:null},'A');
  assert.equal(v.latest.code,'ARCHIVE_A_QUESTION');assert(v.roleStates.B.last);assert.equal(v.roleStates.B.active,false);
  assert(v.events.every(e=>!e.code.endsWith('_REFLECTION')));
  const actor=archiveActing(v,'A',1,{talking:true});assert.equal(actor.mood,m.analyst.emotion);
 }
});
test('original character order and bounded posture',()=>{
 assert.deepEqual(ACTOR_ROLES,['A','C','B']);
 assert.deepEqual([...new Set(Object.values(ARCHIVE_FACES))].sort((a,b)=>a-b),Array.from({length:13},(_,i)=>7+i));
 assert.equal(archiveActing({mode:'SIM'},'A',0),null);
 for(const [mood,mode] of Object.entries(ARCHIVE_FACES)){
  const v={mode:'ARCHIVE_RECORD',roleStates:{B:{last:{emotion:mood}}},latest:{role:'B'}};
  const still=archiveActing(v,'B',1,{talking:true,reducedMotion:true});assert.equal(still.face,mode);assert.equal(still.nod,0);assert.equal(still.roll,0);assert.equal(still.bob,0);
  for(let i=0;i<20;i++){const s=archiveActing(v,'B',i*.19,{talking:true});assert(Math.abs(s.nod)<=.05);assert(Math.abs(s.roll)<=.035);assert(Math.abs(s.bob)<=.024);assert(s.face>=7&&s.face<=19);}
 }
});
test('archive-only local transport: replay/invalid/missing/unsupported endpoint',async()=>{
 let loads=0;const load=async()=>{loads++;return meetings};
 const transport=createArchiveTransport('09',load);
 assert.equal((await (await transport('/api/council/status')).json()).state,'idle');
 const one=await transport('/api/council/start',{method:'POST'});assert.equal(one.status,202);
 const r=await (await transport('/api/council/status')).json();assert.equal(r.result.outcome,'STOPPED');assert.equal(r.revision,1);
 assert.equal((await transport('/api/order',{method:'POST'})).status,404);
 const two=await transport('/api/council/start',{method:'POST'});assert.equal(two.status,202);
 const replay=await (await transport('/api/council/status')).json();assert.equal(replay.revision,2);assert.notEqual(replay.runId,r.runId);assert.deepEqual(replay.events,r.events);assert.equal(loads,1);
 assert.equal((await createArchiveTransport('invalid',load)('/api/council/start',{method:'POST'})).status,422);assert.equal(loads,1);
 assert.equal((await createArchiveTransport('99',load)('/api/council/start',{method:'POST'})).status,404);
 const corrupted=structuredClone(meetings[0]);corrupted.orders=1;assert.throws(()=>makeArchiveRecord(corrupted));
});

test('气泡里只放说得完的话，不切半句',async()=>{
 const {short}=await import('./council-archive.js');const fs=await import('node:fs');
 const list=JSON.parse(fs.readFileSync(new URL('./meetings.json',import.meta.url)));let longest=0;
 for(const m of list)for(const e of makeArchiveRecord(m).events)if(e.bubble){
  assert.doesNotMatch(e.bubble,/…|[，,：]$/u);assert.ok(e.say.startsWith(e.bubble),e.bubble);
  const next=e.say.slice(e.bubble.length);assert.ok(!next||/^[。！？!?；;，,：]|^ \/ /u.test(next)||/[！？!?]$/u.test(e.bubble),e.bubble+'|'+next.slice(0,6));
  longest=Math.max(longest,Array.from(e.bubble).length);
 }
 assert.ok(longest<=34,'最长 '+longest);assert.equal(short('估损3.40，低于4。还有。'),'估损3.40，低于4');
});
