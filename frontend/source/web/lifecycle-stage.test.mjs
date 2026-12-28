import test from 'node:test';import assert from 'node:assert/strict';
import {SCENES,SHOTS,beat,sceneFor,markFor,stageLine,lidClose,noteFall} from '../src/lifecycle-stage.js';
import {LIFECYCLE_MODE,LIFECYCLE_MOODS} from '../src/lifecycle.js';
import {FIXTURE_EVENTS,makeLifecycleRecord} from './council-lifecycle.js';
const view=status=>({mode:LIFECYCLE_MODE,latest:{lifecycle:{status}}});
test('重头戏只在持仓演出里开演，普通状态不抢镜',()=>{
 assert.equal(sceneFor(view('floating_big_loss'),'lifecycle').kind,'guard');assert.equal(sceneFor(view('stale'),'lifecycle').kind,'snow');
 assert.equal(sceneFor(view('floating_gain'),'lifecycle'),null);assert.equal(sceneFor(view('realized_loss'),'finished').kind,'close');
 assert.equal(sceneFor({...view('stale'),mode:'ARCHIVE_RECORD'},'lifecycle'),null);
});
test('每一场都有宽屏和竖屏机位，三个角色都有站位',()=>{for(const {kind,hold} of Object.values(SCENES)){assert.equal(SHOTS[kind].length,2);assert.ok(hold>=1500);for(const r of 'ABC')assert.ok(markFor(kind,r));}});
test('报价断线：先各看各的，再一起回头',()=>{for(const r of 'ABC'){assert.ok(Math.abs(beat('snow',r,.7,0).yaw)>.2);assert.equal(Math.abs(beat('snow',r,1.9,0).yaw),0);}});
test('关了动效：直接给结果，不晃不跳',()=>{for(const {kind} of Object.values(SCENES))for(const r of 'ABC'){const b=beat(kind,r,1.1,3,true);assert.deepEqual([b.y,b.roll,b.yaw,b.squash],[0,0,0,1]);}assert.equal(lidClose(0,true),1);assert.equal(noteFall(0,true),1);});
test('电脑先合，纸条后落',()=>{assert.equal(lidClose(0),0);assert.equal(noteFall(.9),0);assert.equal(lidClose(1.4),1);assert.equal(noteFall(2.4),1);});
test('合成场次走到的每个状态都有台词，未成交不说成交',()=>{for(const s of Object.keys(FIXTURE_EVENTS))for(const e of makeLifecycleRecord(s).events)if(e.lifecycle)assert.ok(stageLine(e.lifecycle).length>3,e.lifecycle.status);for(const s of Object.keys(LIFECYCLE_MOODS))assert.ok(stageLine({status:s,note:'有注释'}).length>2);assert.doesNotMatch(stageLine({status:'pending'}),/成交了/);});
test('这一夜：涨、跌、断线、恢复、收，全是假定记录',()=>{const v=makeLifecycleRecord('night');assert.deepEqual(v.events.filter(e=>e.lifecycle).map(e=>e.lifecycle.status).slice(0,-1),['pending','filled','floating_big_gain','floating_big_loss','stale','recovered','close_pending','realized_gain']);assert.equal(v.result.orders,0);});
