import {LIFECYCLE_MODE,projectLifecycle,lifecycleSummary} from '../src/lifecycle.js';
const ROLES={A:'市场分析员',B:'风险复核员',C:'裁决员'};
const t0=1700000000000, T=(ms)=>t0+ms;
const fixture=(scenario,actions)=>{
 let orderId='F-OPEN';return actions.map(([type,delta,data],i)=>{
  if(type==='CLOSE_ORDER')orderId='F-CLOSE-'+(i+1);
  return {eventId:scenario+'-'+(i+1),seq:i+1,at:T(delta),source:'fixture',positionId:'F-'+scenario,orderId,type,...data};
 });
};
const mark=(delta,unrealized,quoteAt=T(delta))=>['MARK',delta,{unrealized,quoteAt}];
const open=[['OPEN_ORDER',0,{qty:10}],['OPEN_FILL',1000,{qty:10}]];
const close=(delta,qty,realizedDelta,unrealized)=>[['CLOSE_ORDER',delta,{qty}],['CLOSE_FILL',delta+1000,{qty,realizedDelta,...(unrealized===undefined?{}:{unrealized,quoteAt:T(delta+1000)})}]];
export const FIXTURE_EVENTS=Object.freeze({
 night:fixture('night',[...open,mark(2000,8.4),mark(3000,-9.6),mark(35000,8,T(3000)),mark(36000,2.2),...close(37000,10,1.9)]),
 roundtrip:fixture('roundtrip',[...open,mark(2000,1.2),mark(3000,8.4),mark(4000,0),mark(5000,-1.8),mark(6000,-9.6),mark(38000,8,T(5000)),mark(39000,2.2),mark(40000,4.4),...close(41000,4,1.1,2.64),...close(43000,6,.8)]),
 large_gain:fixture('large_gain',[...open,mark(2000,8.2),...close(3000,10,7.65)]),
 modest_loss:fixture('modest_loss',[...open,mark(2000,-1.4),...close(3000,10,-1.67)]),
 large_loss:fixture('large_loss',[...open,mark(2000,-8.25),...close(3000,4,-3.33,-4.8),...close(5000,6,-5.03)]),
 flat_close:fixture('flat_close',[...open,mark(2000,0),...close(3000,10,0)]),
 cancel:fixture('cancel',[['OPEN_ORDER',0,{qty:10}],['CANCEL_OPEN',1000,{}]])
});
const signed=x=>x==null?'—':(x>0?'+':'')+x.toFixed(2);
const sayState=s=>{const v=lifecycleSummary(s);return v.label+'。'+(v.qty>0?'浮动 '+signed(v.unrealized)+' USDT；':'')+(v.realized!=null?'累计已实现 '+signed(v.realized)+' USDT。':'')+(v.openPending||v.closePending?'待成交数量 '+v.pendingQty+'。':'')+v.note;};
export function makeLifecycleRecord(scenario='roundtrip',runId='fixture-'+scenario){
 const fixture=Object.prototype.hasOwnProperty.call(FIXTURE_EVENTS,scenario)?FIXTURE_EVENTS[scenario]:null;if(!fixture)throw Error('unknown fixture');
 const {state,history,ignored}=projectLifecycle(fixture);if(ignored.length||!state.complete)throw Error('invalid fixture');
 const events=[{seq:1,phase:'snapshot',code:'LIFECYCLE_SNAPSHOT',say:'合成持仓回放，所有委托和成交只是假定记录，不连接交易所。'}];
 for(const {event,state:s} of history){
  events.push({seq:events.length+1,phase:'lifecycle_result',code:'LIFECYCLE_'+event.type,say:sayState(s),bubble:s.label,lifecycle:s});
 }
 const result={outcome:'LIFECYCLE_COMPLETE',decision:'LIFECYCLE_COMPLETE',reason:'LIFECYCLE_COMPLETE',why:'演出已结束，未连接真实账户，真实委托和成交均为 0。',orders:0,fills:0,balance:null,executionCalled:false,virtualOrderCreated:false,lifecycle:true,position:state,validation:[]};
 events.push({seq:events.length+1,phase:'finished',code:'LIFECYCLE_COMPLETE',say:result.why,lifecycle:state});
 return {runId,scenario,state:'completed',revision:0,roles:ROLES,events,market:null,result,mode:LIFECYCLE_MODE,limitation:'合成记录；不交易，不读取真实账户。'};
}
export function createLifecycleTransport(scenario='night'){
 let view={runId:null,scenario:null,state:'idle',revision:0,roles:ROLES,events:[],market:null,result:null,mode:LIFECYCLE_MODE};let count=0;
 const send=(x,status=200)=>new Response(JSON.stringify(x),{status,headers:{'Content-Type':'application/json'}});
 return async(path,options={})=>{
  if(path==='/api/council/status'&&(options.method??'GET')==='GET')return send(view);
  if(path==='/api/council/start'&&options.method==='POST'){
   try{const body=JSON.parse(options.body??'{}');const choice=Object.prototype.hasOwnProperty.call(FIXTURE_EVENTS,body.scenario)?body.scenario:scenario;
    view={...makeLifecycleRecord(choice,'fixture-'+choice+'-'+(++count)),revision:count};return send({runId:view.runId},202);
   }catch{return send({detail:'无效的离线演出'},422);}
  }
  return send({detail:'仅支持离线合成回放'},404);
 };
}
