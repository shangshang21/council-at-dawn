import test from 'node:test';import assert from 'node:assert/strict';
import {projectLifecycle,lifecycleSummary,lifecycleActing,LIFECYCLE_MODE} from '../src/lifecycle.js';
import {FIXTURE_EVENTS,makeLifecycleRecord,createLifecycleTransport} from './council-lifecycle.js';
import {visibleCouncil} from '../src/council-textures.js';
const run=(events=FIXTURE_EVENTS.roundtrip,options={})=>projectLifecycle(events,options);
const source='fixture',t=1700000000000;
const e=(seq,type,data={})=>({eventId:'E-'+seq,seq,at:t+1000*seq,source,positionId:'P-1',orderId:'O-1',type,...data});
const op=[e(1,'OPEN_ORDER',{qty:10}),e(2,'OPEN_FILL',{qty:10})];
const mk=(seq,unrealized)=>e(seq,'MARK',{unrealized,quoteAt:t+1000*seq});
const cp=(seq,qty=10,orderId='C-1')=>e(seq,'CLOSE_ORDER',{qty,orderId});
const fill=(seq,qty,realizedDelta,orderId='C-1')=>e(seq,'CLOSE_FILL',{qty,realizedDelta,orderId,unrealized:-1,quoteAt:t+1000*seq});
test('six deterministic synthetic scenarios, no actual orders, no future in snapshots',()=>{
 for(const [scenario,raw] of Object.entries(FIXTURE_EVENTS)){const v=makeLifecycleRecord(scenario);assert.equal(v.mode,LIFECYCLE_MODE);assert.equal(v.result.orders,0);assert.equal(v.result.fills,0);assert.equal(v.result.executionCalled,false);assert.equal(v.result.virtualOrderCreated,false);assert.equal(run(raw).ignored.length,0);assert.ok(v.result.position.complete);
  for(let i=1;i<v.events.length;i++){const partial={...v,events:v.events.slice(0,i+1),result:i===v.events.length-1?v.result:null};const view=visibleCouncil(partial,i===v.events.length-1?'finished':'lifecycle');assert.equal(view.latest?.seq,i+1);assert.equal(view.position?.lastEventId,v.events[i]?.lifecycle?.lastEventId);assert.equal(view.result,i===v.events.length-1?v.result:null);for(const role of ['A','B','C']){const a=lifecycleActing(view,role,2.3,{reducedMotion:true});assert.ok(a.face>=7&&a.face<=19);assert.equal(a.mood,view.position.moods[role]);assert.equal(a.bob,0);}}
 }
});
test('pending is not open, confirmed fill is not realized',()=>{const pending=run([op[0]]).state;assert.equal(pending.qty,0);assert.equal(pending.openPending,true);assert.equal(pending.realized,null);assert.equal(pending.unrealized,null);assert.equal(run(op).state.status,'filled');assert.equal(run(op).state.qty,10);assert.equal(run(op).state.realized,null);});
test('floating states sign and boundaries',()=>{for(const [value,status] of [[0,'flat'],[4.99,'floating_gain'],[5,'floating_big_gain'],[-4.99,'floating_loss'],[-5,'floating_big_loss']]){const s=run([...op,mk(3,value)]).state;assert.equal(s.status,status);assert.equal(s.unrealized,value);assert.equal(s.realized,null);}});
test('realized amounts are net fill event values, never last mark',()=>{const s=run([...op,mk(3,9),cp(4),fill(5,10,-5.25)]).state;assert.equal(s.status,'realized_big_loss');assert.equal(s.realized,-5.25);assert.equal(s.unrealized,null);assert.equal(s.qty,0);});
test('partial opening, partial fill of one close order, pendings persist',()=>{
 const list=[e(1,'OPEN_ORDER',{qty:10}),e(2,'OPEN_FILL',{qty:4}),e(3,'OPEN_FILL',{qty:6}),cp(4,6),fill(5,2,3)];
 const s=run(list).state;assert.equal(run(list.slice(0,2)).state.status,'filled_partial');assert.equal(s.qty,8);assert.equal(s.pendingQty,4);assert.equal(s.closePending,true);assert.equal(s.realized,3);assert.equal(s.unrealized,-1);assert.equal(run([...list,fill(6,4,-5)]).state.status,'partial_loss');assert.equal(run([...list,fill(6,4,-5)]).state.realized,-2);
});
test('close order pending after any mark, no realization until fill',()=>{const s=run([...op,cp(3),e(4,'MARK',{orderId:'C-1',unrealized:-6,quoteAt:t+4000})]).state;assert.equal(s.closePending,true);assert.equal(s.pendingQty,10);assert.equal(s.realized,null);assert.equal(s.status,'floating_big_loss');});
test('unknown realized settlement still closes, never substitutes 0 or mark',()=>{const s=run([...op,mk(3,9),cp(4),fill(5,10,null)]).state;assert.equal(s.status,'realized_unknown');assert.equal(s.realized,null);assert.equal(s.unrealized,null);assert.equal(s.qty,0);assert.equal(s.complete,true);});
test('stale, missing, malformed, and future quotes cannot be used as current',()=>{for(const val of [null,NaN,'5',Infinity]){assert.equal(run([...op,mk(3,val)]).state.status,'stale');assert.equal(run([...op,mk(3,val)]).state.unrealized,null);}
 for(const quoteAt of [t-60000,t+4000])assert.equal(run([...op,e(3,'MARK',{quoteAt,unrealized:4})]).state.status,'stale');
 const timed=run([...op,mk(3,8),cp(4)],{nowMs:t+60000}).state;assert.equal(timed.unrealized,null);assert.equal(timed.closePending,true);assert.equal(timed.status,'stale');
 const recovered=run([...op,e(3,'DATA_GAP'),mk(4,-7)]).state;assert.equal(recovered.status,'recovered');assert.equal(recovered.unrealized,-7);assert.equal(recovered.valuation,'floating_big_loss');assert.equal(recovered.moods.A,'startled');
});
test('dedup, stale sequence, other position/order, invalid fill, unknown source',()=>{
 const a=mk(3,2);const {state,history,ignored}=run([...op,a,a,e(2,'MARK',{unrealized:3}),e(4,'MARK',{positionId:'P-2',unrealized:10}),e(5,'MARK',{orderId:'O-2',unrealized:10}),e(6,'CLOSE_FILL',{qty:1,realizedDelta:999}),e(7,'MARK',{source:'real'})]);assert.equal(history.length,3);assert.equal(ignored.length,6);assert.equal(state.unrealized,2);
 const src='verified-readonly',open=op.map(x=>({...x,source:src}));const v=run(open,{source:src});assert.equal(v.state.qty,0);assert.equal(v.ignored[0].reason,'unverified-fill');
});
test('transport handles only synthetic status and start, no trading endpoints',async()=>{
 const tr=createLifecycleTransport('roundtrip');let r=await tr('/api/council/status');assert.equal((await r.json()).state,'idle');
 r=await tr('/api/council/start',{method:'POST',body:JSON.stringify({scenario:'large_gain'})});assert.equal(r.status,202);
 const record=await (await tr('/api/council/status')).json();assert.equal(record.result.position.status,'realized_big_gain');assert.equal(record.result.orders,0);
 assert.equal((await tr('/api/order',{method:'POST'})).status,404);
 assert.throws(()=>makeLifecycleRecord('constructor'));assert.equal((await tr('/api/council/start',{method:'POST',body:'{"scenario":"__proto__"}'})).status,202);
});
