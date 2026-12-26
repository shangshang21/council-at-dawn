import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRecordedTransport} from './council-replay.js';
const records=JSON.parse(readFileSync(new URL('./council-recordings.json',import.meta.url),'utf8'));
test('public mode exposes only fixed recorded cases and does not call fetch',async()=>{
 const old=globalThis.fetch;
 globalThis.fetch=()=>{throw Error('external network forbidden')};
 try{
  const api=createRecordedTransport(records);
  const idle=await(await api('/api/council/status')).json();
  assert.equal(idle.state,'idle');
  let previous=idle.revision;
  for(const scenario of ['hold','reject','timeout']){
    const start=await api('/api/council/start',{method:'POST',body:JSON.stringify({scenario})});
    assert.equal(start.status,202);
    const {runId}=await start.json();
    const r=await(await api('/api/council/status')).json();
    assert.equal(r.runId,runId);
    assert.ok(r.revision>previous); previous=r.revision;
    assert.equal(r.mode,'RECORDED_PAPER_TEST');
    assert.equal(r.state,'completed');
    assert.deepEqual(r.events,records[scenario].events);
    assert.deepEqual(r.result,records[scenario].result);
    assert.equal(r.result.orders,0);
    assert.equal(r.result.fills,0);
    assert.equal(r.result.executionCalled,false);
  }
  assert.equal((await api('/api/order',{method:'POST',body:'{}'})).status,404);
  assert.equal((await api('/api/council/start',{method:'POST',body:'{"scenario":"live"}'})).status,422);
  assert.equal((await api('/api/council/start',{method:'POST',body:'{"scenario":"hold","funds":1}'})).status,422);
 }finally{globalThis.fetch=old}
});
