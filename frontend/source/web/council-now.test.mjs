import {test} from 'node:test';import assert from 'node:assert/strict';import {createNow,createSim} from './council-now.js';
// A hand-cranked feed: no network, no real time.
function rig({up=.001,range=.0004}={}){let t=1e12,p=50000,feed;const now=createNow({clock:()=>t,feedOnly:f=>{feed=f;for(let i=0;i<30;i++){const c=i<25?p:p;f.put({t:t-(30-i)*6e4,open:c,high:c*(1+range/2),low:c*(1-range/2),close:c});}tick(p*(1+up));}});
 function tick(x){p=x;feed.quote({last:x,bidPx:x-.1,askPx:x+.1,open24h:49000});}
 return {now,tick,time:d=>{t+=d;tick(p);},stale:()=>{t+=60000;},price:()=>p};}
async function play(r,at={}){await r.now.fetch('/s');await r.now.fetch('/start',{method:'POST'});for(let i=0;i<20;i++){const v=await(await r.now.fetch('/s')).json();at[v.events.length]?.();if(v.state==='completed')return v;r.now.advance(v.events.length);}throw Error('没走完');}
test('涨了、亏得起、价钱没跑：四关都过，也不下单',async()=>{const v=await play(rig());assert.equal(v.result.outcome,'ACCEPTED');assert.deepEqual(v.result.validation.map(x=>x.status),['READY','READY','READY','READY']);assert.equal(v.result.orders,0);assert.equal(v.result.executionCalled,false);});
test('写到第三关之后价钱跑了：第四关打叉',async()=>{const r=rig();const v=await play(r,{10:()=>r.tick(r.price()*1.002)});assert.equal(v.result.outcome,'REJECTED');assert.equal(v.result.validation[3].reason,'PRICE_MOVED');});
test('波动太大：风险那关打叉',async()=>{const v=await play(rig({up:.004,range:.002}));assert.equal(v.events[4].code,'B_RISK_REJECT');assert.equal(v.result.validation[2].status,'REJECTED');});
test('没动静和在跌：都不动，不走四关',async()=>{for(const up of [0,-.003]){const v=await play(rig({up}));assert.equal(v.result.outcome,'HOLD');assert.equal(v.result.validation.length,0);}});
test('上一句没写完，不算下一句',async()=>{const r=rig();await r.now.fetch('/s');await r.now.fetch('/start',{method:'POST'});r.now.advance(0);r.now.advance(-1);assert.equal((await(await r.now.fetch('/s')).json()).events.length,1);});
test('行情断了就停，不拿旧价钱演',async()=>{const r=rig();await r.now.fetch('/s');r.stale();assert.equal((await r.now.fetch('/s')).status,503);assert.equal(r.now.live(),null);assert.equal(r.now.wake(),null);});

test('模拟盘：拉一把会叫醒他们，过关前砸一下会在第四关打叉',async()=>{
 let t=1e12,s=7;const random=()=>(s=(s*16807)%2147483647)/2147483647,sim=createSim({clock:()=>t,random});const run=ms=>{for(let i=0;i<ms/50;i++){t+=50;sim.tick();}};
 await sim.fetch('/s');sim.mark(false);run(10000);assert.equal(sim.wake(),null);sim.push(1);run(4000);assert.equal(sim.wake(),'moved');
 await sim.fetch('/start',{method:'POST'});let v;for(let i=0;i<20;i++){v=await(await sim.fetch('/s')).json();if(v.state==='completed')break;if(v.events.length===10)sim.push(-1);run(2600);sim.advance(v.events.length);}
 assert.equal(v.result.outcome,'REJECTED');assert.equal(v.result.validation[3].reason,'PRICE_MOVED');});
