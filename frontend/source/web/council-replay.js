// Public static view: replay only the verified offline fixture record.
// No simulated timing, no market or model calls, never submits orders.
export function createRecordedTransport(records) {
 let revision=0, counter=0;
 let view={runId:null,scenario:null,state:'idle',revision,roles:{A:'市场分析员',B:'风险审查员',C:'最终裁决员'},events:[],market:null,result:null,mode:'RECORDED_PAPER_TEST',limitation:'公开静态版——离线校验记录回放，不运行后台'};
 const reply=(obj,status=200)=>new Response(JSON.stringify(obj),{status,headers:{'Content-Type':'application/json'}});
 return async (path,options={})=>{
  if(path==='/api/council/status'&&(options.method??'GET')==='GET')return reply(view);
  if(path==='/api/council/start'&&options.method==='POST'){
   let body;try{body=JSON.parse(options.body)}catch{return reply({detail:'invalid scenario'},422)}
   if(!body||Object.keys(body).length!==1||!['hold','reject','timeout'].includes(body.scenario)||!Object.prototype.hasOwnProperty.call(records,body.scenario))return reply({detail:'invalid scenario'},422);
   view={...records[body.scenario],runId:'record-'+(++counter),revision:++revision,mode:'RECORDED_PAPER_TEST',limitation:'公开静态版——离线校验记录回放，不运行后台'};
   return reply({runId:view.runId},202);
  }
  return reply({detail:'recorded display only'},404);
 };
}
