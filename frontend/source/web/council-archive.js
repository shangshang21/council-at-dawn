// Archived real subagent transcripts. A local replay, not a model or order service.
const ROLES={A:'市场分析员',B:'风险复核员',C:'裁决员'};
export const ARCHIVE_MODE='ARCHIVE_RECORD';
const roles={A:'analyst',B:'reviewer',C:'adjudicator'};
const outcomes=new Set(['ACCEPTED','REJECTED','HOLD','STOPPED']);
const nonblank=v=>typeof v==='string'&&v.trim().length>0;
const finite=v=>typeof v==='number'&&Number.isFinite(v);
const pct=v=>finite(v)?(v>=0?'+':'')+v.toFixed(3)+'%':'未知';
// 气泡只放一句说得完的话：先取第一句，太长就取到最近的逗号，绝不从半句中间切开。全文在档案页里。
export const short=(v,max=26)=>{
 const first=(String(v??'').trim().match(/^.*?[。！？!?；;]/u)?.[0]??String(v??'').trim()).split(' / ')[0];
 if(Array.from(first).length<=max)return first.replace(/[。；;]$/u,'');
 let out='';for(const part of first.match(/[^，,：]+[，,：]?/gu)??[first]){if(out&&Array.from(out+part).length>max)break;out+=part;}
 return out.replace(/[，,：。；;]$/u,'');
};
const sourceOf=m=>m.kind==='historical'?'Binance Vision · BTCUSDT 历史分钟收盘（不交易）':'虚构行情 · 离线模拟';
export function makeArchiveRecord(m,runId='archive-'+m?.id){
 if(!m||!/^[0-9]{2}$/.test(String(m.id))||!['historical','synthetic'].includes(m.kind)||!outcomes.has(m.final_outcome)||m.gate?.outcome!==m.final_outcome||!finite(m.snapshot?.move_pct)||!finite(m.snapshot?.range_pct)||m.orders!==0||m.fills!==0||!Array.isArray(m.gate?.checks)||m.gate.checks.length!==4)throw new Error('invalid archived meeting');
 if(m.kind==='historical'&&(!finite(m.snapshot.price)||!nonblank(m.snapshot.utc)||!m.source?.url?.startsWith('https://data.binance.vision/')||m.snapshot.spread!=='UNKNOWN'||m.final_outcome!=='HOLD'))throw Error('invalid historical provenance');
 for(const k of Object.values(roles))if(!m[k]||!nonblank(m[k].say)||!nonblank(m[k].reflection))throw new Error('incomplete transcript');
 const statuses=m.gate.checks.map(g=>g.status);
 if(m.final_outcome==='ACCEPTED'&&!statuses.every(x=>x==='READY'))throw Error('accepted gate contradiction');
 if(m.final_outcome==='REJECTED'&&!statuses.includes('REJECTED'))throw Error('missing rejection');
 if(m.final_outcome==='HOLD'&&!statuses.every(x=>x==='SKIPPED'))throw Error('hold gates contradiction');
 if(m.final_outcome==='STOPPED'&&statuses[3]!=='STOPPED')throw Error('missing stopped gate');
 const historical=m.kind==='historical', source=sourceOf(m), sourceLabel=m.source_label??source;
 const market={symbol:historical?'BTCUSDT · 历史':'虚构行情',price:historical?m.snapshot.price:null,bid:null,ask:null,dir:null,move5:m.snapshot.move_pct,change4h:m.snapshot.move_pct,change1d:null,move24:null,range:m.snapshot.range_pct,candles:[],source,sourceLabel,kind:m.kind,utc:m.snapshot.utc??null};
 const events=[];
 const add=(phase,code,say,rest={})=>events.push({seq:events.length+1,phase,code,say,...rest});
 const speech=(r,code,text,mood,turnType='speech',target=null)=>{
  if(!nonblank(text))return;
  add(r+'_result',code,text,{role:r,bubble:short(text),emotion:mood??'thoughtful',turnType,target});
 };
 add('snapshot','ARCHIVE_SNAPSHOT',historical?'历史分钟收盘 '+m.snapshot.price+' · '+m.snapshot.utc+'；盘口价差未知。':'虚构行情 · 第 '+m.id+' 场；5分钟 '+pct(m.snapshot.move_pct)+'。',{market});
 for(const r of ['A','B']){
  const x=m[roles[r]];add(r+'_start','ARCHIVE_'+r+'_START',x.say,{role:r,bubble:short(x.say),emotion:x.emotion??'attentive',turnType:'opening'});
  speech(r,'ARCHIVE_'+r+'_INDEPENDENT',x.evidence+(x.counterargument?' / 反证：'+x.counterargument:''),x.emotion,'independent');
 }
 const a=m.analyst,b=m.reviewer,c=m.adjudicator;
 speech('A','ARCHIVE_A_QUESTION',a.question,a.emotion,'question','B');
 speech('B','ARCHIVE_B_REPLY',b.reply,b.emotion_reply??b.emotion,'response','A');
 speech('B','ARCHIVE_B_QUESTION',b.question,b.emotion,'question','A');
 speech('A','ARCHIVE_A_REPLY',a.reply,a.emotion_reply??a.emotion,'response','B');
 add('C_start','ARCHIVE_C_START',c.say,{role:'C',bubble:short(c.say),emotion:c.emotion??'thoughtful',turnType:'opening'});
 speech('C','ARCHIVE_C_REASON',c.reason+(c.uncertainty?' / 待确认：'+c.uncertainty:''),c.emotion,'adjudication');
 const validation=[];
 if(m.final_outcome!=='HOLD'){
  for(const [i,g] of m.gate.checks.entries()){
   if(g.status==='STOPPED'||g.status==='SKIPPED')continue;
   if(g.status!=='READY'&&g.status!=='REJECTED')throw Error('invalid gate status');
   const gate={layer:i+1,status:g.status,reason:g.status==='REJECTED'?'ARCHIVE_GATE_REJECTED':'ARCHIVE_GATE_READY'};
   validation.push(gate);add('validation',gate.reason,g.name+'：'+g.detail,gate);
  }
 }
 const verdict={HOLD:'先不动；四道关未启动。',REJECTED:'否决；至少一关未通过。',ACCEPTED:'模拟通过；仅记录在纸上，不下单。',STOPPED:'报价失效；第四关未进行，会议中止。'}[m.final_outcome];
 speech('C','ARCHIVE_DECISION',verdict,c.emotion,'decision');
 const future='之后的回看（并非事前证据） · 24小时 '+pct(m.future?.h24_pct)+'；72小时 '+pct(m.future?.h72_pct)+(historical?'。历史收盘变化，不是实际收益。':'。虚构后续，不是实际收益。');
 speech('C','ARCHIVE_FUTURE',future,'thoughtful','future');
 for(const r of ['A','B','C'])speech(r,'ARCHIVE_'+r+'_REFLECTION',m[roles[r]].reflection,m.emotion_after?.[roles[r]]??m[roles[r]].emotion_after??'thoughtful','reflection');
 const result={outcome:m.final_outcome,decision:m.final_outcome,reason:m.final_outcome,why:verdict,validation,orders:0,fills:0,balance:null,executionCalled:false,virtualOrderCreated:false,archive:true};
 add('finished',m.final_outcome,verdict+' 本次是离线档案回放，0 下单，0 成交。');
 return {runId,scenario:'archive',state:'completed',revision:0,roles:ROLES,events,market,result,mode:ARCHIVE_MODE,archive:{id:String(m.id),kind:m.kind,source,sourceLabel,date:m.date_label??m.date??'',title:m.title},limitation:'离线复演已归档子代理讨论；不发起实时模型、交易或报价连接。'};
}
export function createArchiveTransport(id,load=async()=>{
 const res=await fetch('./meetings.json',{cache:'no-store',credentials:'same-origin'});if(!res.ok)throw Error('archive missing');return res.json();
}){
 let view={runId:null,scenario:null,state:'idle',revision:0,roles:ROLES,events:[],market:null,result:null,mode:ARCHIVE_MODE};let count=0;let records=null;
 const reply=(obj,status=200)=>new Response(JSON.stringify(obj),{status,headers:{'Content-Type':'application/json'}});
 return async(path,options={})=>{
  if(path==='/api/council/status'&&(options.method??'GET')==='GET')return reply(view);
  if(path==='/api/council/start'&&options.method==='POST'){
   if(!/^[0-9]{2}$/.test(String(id)))return reply({detail:'invalid archive id'},422);
   try{records??=await load();if(!Array.isArray(records)||records.filter(m=>String(m.id)===id).length!==1)return reply({detail:'archive not found'},404);
    const r=makeArchiveRecord(records.find(m=>String(m.id)===id),'archive-'+id+'-'+(++count));view={...r,revision:count};return reply({runId:view.runId},202);
   }catch(e){return reply({detail:'archive invalid / unavailable'},422);}
  }
  return reply({detail:'archive replay only'},404);
 };
}
