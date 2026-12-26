// 同一个漫画场景的另一组屏幕贴图。仅消费本地离线会议 API 的快照。
// 不生成价量序列，不推断缺失数据，不展示或仿制交易所下单界面。
const UI = 'UI,"PingFang SC","Noto Sans SC",sans-serif';
const MONO = '"SF Mono",Menlo,Consolas,monospace';
const C = {bg:'#15131f', card:'#221e2e', border:'#403547', paper:'#f5e8ce', muted:'#baa893', dim:'#84776e', a:'#80bdfd', b:'#b9afff', c:'#f4a05d', yellow:'#f2d38a', teal:'#85cfb7', red:'#f0a2aa'};
export const ROLES = ['A','B','C'];
const ROLE = {A:{label:'市场分析员', color:C.a}, B:{label:'风险审查员',color:C.b}, C:{label:'最终裁决员', color:C.c}};
const LEVEL = {idle:-1,snapshot:0,A:1,B:2,C:3,validation:4,finished:5,error:5};
const eLevel = e => e?.role && ROLES.includes(e.role) ? LEVEL[e.role] : e?.phase==='snapshot'?0:e?.phase==='validation'?4:5;
const clean=v=>v==null||v===''?'—':String(v).replace(/[\u0000-\u001f\u007f]/g,' ').slice(0,260);
const num=v=>v==null||v===''||!Number.isFinite(Number(v))?'—':Number(v).toLocaleString('en-US',{maximumFractionDigits:4});
const pct=v=>v==null||v===''||!Number.isFinite(Number(v))?'—':'≈'+Number(v).toFixed(2)+'%';
export function visibleCouncil(s, phase='idle') {
  const level = LEVEL[phase]??-1;
  const events=Array.isArray(s?.events)?s.events.filter(e=>eLevel(e)<=level):[];
  const market=level>=0?s?.market:null, result=level>=4?s?.result:null;
  const roleStates=Object.fromEntries(ROLES.map(role=>{
    const es=events.filter(e=>e.role===role), last=es.at(-1);
    const isError=last?.phase?.endsWith('_error'), isResult=last?.phase?.endsWith('_result'), isStart=last?.phase?.endsWith('_start');
    return [role,{role,last,label:isError?'异常':isResult?'收到':isStart?'处理中':phase==='finished'||phase==='error'?'未调用':'待命',text:last?.text??(phase==='finished'||phase==='error'?'本轮未收到此角色回复。':'等待本轮分配。'),active:phase===role && !!last&&!isError,done:!!isResult,error:!!isError}];
  }));
  return {phase,level,events,market,result,roleStates,latest:events.at(-1), scenario:s?.scenario, run:s?.runId, state:s?.state};
}
function rect(g,x,y,w,h,color,r=0) {g.fillStyle=color;g.beginPath();g.roundRect(x,y,w,h,r);g.fill();}
function rule(g,x,y,w,color=C.border,h=3) {g.fillStyle=color;g.fillRect(x,y,w,h);}
function txt(g,s,x,y,z=38,color=C.paper,weight=600,align='left',mono=false) {g.font=`${weight} ${z}px ${mono?MONO:UI}`;g.fillStyle=color;g.textAlign=align;g.textBaseline='alphabetic';g.fillText(clean(s),x,y);}
function wrap(g,s,x,y,width,z=40,color=C.paper,lines=3,gap=1.37,w=500) {
  g.font=`${w} ${z}px ${UI}`;g.textAlign='left';g.fillStyle=color;g.textBaseline='alphabetic';
  let arr=[],buf='';for(const ch of [...clean(s)]) {if(buf&&g.measureText(buf+ch).width>width){arr.push(buf);buf=ch;}else buf+=ch;}if(buf)arr.push(buf);if(arr.length>lines){arr=arr.slice(0,lines);let end=arr[lines-1];while(end&&g.measureText(end+'…').width>width)end=end.slice(0,-1);arr[lines-1]=end+'…';}
  arr.forEach((a,i)=>g.fillText(a,x,y+i*z*gap)); return y+arr.length*z*gap;
}
const phaseLabel=p=>({idle:'休息中',snapshot:'资料入场',A:'市场分析',B:'风险审核',C:'最终裁决',validation:'四层校验',finished:'会议结束',error:'安全停止'})[p]??'等待';
function heading(g,w,p,x=64,y=70){txt(g,'PAPER COUNCIL',x,y,35,C.yellow,800);txt(g,'离线合成测试',w-x,y,31,C.teal,700,'right');rule(g,x,y+20,w-2*x);}
function roleCard(g,v,r,x,y,w,h,small=false){
  const s=v.roleStates[r], col=ROLE[r].color;
  rect(g,x,y,w,h,C.card,20);rect(g,x,y,8,h,col,4);
  txt(g,r,x+28,y+54,44,col,800,'left');
  txt(g,ROLE[r].label,x+88,y+52,38,C.paper,700);
  txt(g,s.label,x+w-26,y+50,33,s.error?C.red:s.active?C.yellow:s.done?C.teal:C.dim,800,'right');
  rule(g,x+26,y+72,w-52);
  wrap(g,s.text,x+28,y+119,w-56,small?36:38,s.last?C.paper:C.dim,small?2:3,1.26);
}
function topQuote(g,v,w,x,y){
  txt(g,v.market?.symbol??'等待行情快照',x,y,48,C.paper,800);
  txt(g,num(v.market?.price),w-x,y,64,C.yellow,700,'right',true);
  txt(g,'合成固定行情 · 非实时价格',x,y+60,34,C.muted,500);
}
function candles(g,m,x,y,w,h){
  const rows=Array.isArray(m?.candles)?m.candles.filter(q=>q&&q.open!=null&&q.close!=null&&q.high!=null&&q.low!=null&&[q.open,q.close,q.high,q.low].every(v=>Number.isFinite(Number(v)))):[];
  if(!rows.length){rect(g,x,y,w,h,C.card,20);txt(g,'尚无 K 线',x+w/2,y+h/2+10,42,C.dim,600,'center');return;}
  const hi=Math.max(...rows.map(q=>+q.high));const lo=Math.min(...rows.map(q=>+q.low));const range=Math.max((hi-lo), Math.abs(hi)*1e-6,1e-8), py=n=>y+45+(hi-n)/range*(h-115);
  rect(g,x,y,w,h,C.card,20);
  for(let i=0;i<4;i++)rule(g,x+26,y+45+i*(h-115)/3,w-52,C.border,2);
  rows.forEach((q,i)=>{const mid=x+(i+.5)*w/rows.length;const same=+q.open===+q.close;const col=same?C.yellow:+q.close>+q.open?C.teal:C.red;
    g.strokeStyle=col;g.lineWidth=8;g.beginPath();g.moveTo(mid,py(+q.high));g.lineTo(mid,py(+q.low));g.stroke();
    rect(g,mid-41,Math.min(py(+q.open),py(+q.close)),82,Math.max(6,Math.abs(py(+q.open)-py(+q.close))),col,4);
    txt(g,q.period??'—',mid,y+h-24,34,C.muted,600,'center');});
  txt(g, num(hi),x+25,y+35,23,C.muted,500,'left',true);txt(g,num(lo),x+25,y+h-62,23,C.muted,500,'left',true);
}
const valStatus=v=>v==null?'未执行':clean(v.status??v.result??'未提供');
function resultBlock(g,v,x,y,w,h){
  const r=v.result, final=v.phase==='finished'||v.phase==='error';
  const vs=Array.isArray(r?.validation)?r.validation:v.events.filter(e=>e.phase==='validation'&&e.layer!=null);
  rect(g,x,y,w,h,C.card,18);
  if(!r&&!vs.length){
    txt(g,final?'没有有效会议结果':'等待校验与裁决',x+28,y+55,40,C.muted,700);
    wrap(g,final?'没有收到可核验结果；不填补订单或仓位。':'只在实际收到会议结果后显示。',x+28,y+115,w-56,34,C.dim,3);
    return;
  }
  const outcome=clean(r?.outcome), decision=clean(r?.decision);
  txt(g,r?'结果 / '+outcome:'程序校验进行中',x+28,y+55,38,C.yellow,800);
  txt(g,decision,x+w-25,y+55,44,C.paper,800,'right',true);
  for(let i=1;i<=4;i++){
    const item=vs.find(q=>+q.layer===i), yy=y+119+(i-1)*63;
    txt(g,'L'+i,x+30,yy,34,C.muted,700,'left',true);
    txt(g,valStatus(item),x+w-26,yy,34,item?.status==='READY'?C.teal:item?.status==='REJECTED'?C.red:C.dim,700,'right');
  }
  rule(g,x+24,y+344,w-48);
  if(final&&r){txt(g,'虚拟订单 '+clean(r.orders)+'   |   成交 '+clean(r.fills),x+28,y+400,35,C.paper,700);txt(g,'余额 '+num(r.balance)+' USDT',x+28,y+450,34,C.muted,600);txt(g,'执行层：未调用 / 真实订单：无',x+28,y+505,29,C.teal,600);}
}
export function councilPhone(g,s,phase='idle'){
  const v=visibleCouncil(s,phase), W=1170, H=2532;
  g.clearRect(0,0,W,H);rect(g,0,0,W,H,C.bg,150);
  rect(g,W/2-130,45,260,65,'#08080d',33);
  txt(g,'离线',100,95,36,C.teal,700);txt(g,'PAPER',W-85,95,32,C.yellow,700,'right');
  heading(g,W,v,62,205);txt(g,phaseLabel(phase),62,325,70,C.paper,800);txt(g,v.scenario?'本轮 '+clean(v.scenario):'未启动',W-62,325,36,C.muted,600,'right');
  rule(g,62,365,W-124);
  topQuote(g,v,W,62,450);
  // 两根 K 线来自真实 fixture 的 4H 和 1D；禁止补出逐时序列。
  candles(g,v.market,62,548,W-124,400);
  txt(g,'会议记录',62,1024,48,C.paper,800);txt(g,'角色皮肤为漫画演绎',W-62,1024,29,C.dim,600,'right');
  ROLES.forEach((r,i)=>roleCard(g,v,r,62,1070+i*266,W-124,244,true));
  if(v.level>=4)resultBlock(g,v,62,1878,W-124,560);
  else {rect(g,62,1878,W-124,560,C.card,20);txt(g,'本轮状态',92,1945,40,C.muted,600);wrap(g,v.latest?.text??'待启动：不会自行模拟买卖或下单。',92,2040,W-184,54,C.paper,5,1.3);txt(g,'仅展示会议与校验 · 不连接交易所',92,2385,34,C.teal,600);}
  rect(g,W/2-190,2480,380,12,C.paper,5);
}
export function councilMonitor(g,s,phase='idle'){
  const W=1080,H=1920,v=visibleCouncil(s,phase);
  g.fillStyle=C.bg;g.fillRect(0,0,W,H);heading(g,W,v,54,86);
  txt(g,'资料快照',54,184,58,C.paper,800);txt(g,phaseLabel(phase),W-54,186,37,C.yellow,700,'right');
  topQuote(g,v,W,54,280);
  candles(g,v.market,54,395,W-108,720);
  const m=v.market;
  const stats=[['4H 变化',pct(m?.change4h)],['1D 变化',pct(m?.change1d)],['买一 · fixture',num(m?.bid)],['卖一 · fixture',num(m?.ask)]];
  stats.forEach(([k,n],i)=>{const x=54+(i%2)*494,y=1162+Math.floor(i/2)*172;rect(g,x,y,478,155,C.card,16);txt(g,k,x+24,y+49,33,C.muted,600);txt(g,n,x+24,y+117,50,C.paper,700,'left',true);});
  rule(g,54,1518,W-108);
  txt(g,'唯一资料来源：合成离线夹具',54,1585,40,C.teal,700);
  wrap(g,'原后台 MarketSnapshot 投影。没有即时涨跌、深度或成交量。',54,1652,W-108,35,C.muted,3,1.38);
  wrap(g,'行情仅供研究 / 不构成交易建议',54,1835,W-108,32,C.dim,2);
  return g.canvas;
}
export function councilLaptop(g,s,phase='idle',actorCanvases=[]){
  const W=2048,H=1280,v=visibleCouncil(s,phase);
  g.fillStyle=C.bg;g.fillRect(0,0,W,H);
  heading(g,W,v,76,95);txt(g,'三个角色，一次会议',76,213,74,C.paper,800);
  txt(g,'纸面研究 · '+phaseLabel(phase),W-76,210,47,C.yellow,700,'right');
  const positions=[{r:'A',i:0},{r:'C',i:1},{r:'B',i:2}];
  positions.forEach(({r,i})=>{
    const x=76+i*650, w=594, y=292;
    roleCard(g,v,r,x,y,w,310,false);
    rect(g,x,y+340,w,466,C.card,20);
    if(v.level<=0&&actorCanvases[i]){
      const a=actorCanvases[i], k=Math.min(440/a.width,350/a.height);
      g.drawImage(a,x+(w-a.width*k)/2,y+374+(350-a.height*k)/2,a.width*k,a.height*k);
      txt(g,'漫画角色',x+w/2,y+766,32,C.muted,600,'center');
    }else{
      const rr=v.roleStates[r];
      txt(g,rr.label,x+40,y+435,68,ROLE[r].color,800);
      wrap(g,rr.text,x+40,y+525,w-80,43,rr.last?C.paper:C.dim,5,1.46);
    }
  });
  rule(g,76,1145,W-152);
  const b=v.level>=5&&v.result?'裁决 '+clean(v.result.decision)+'  /  订单 '+clean(v.result.orders)+'  /  成交 '+clean(v.result.fills):'真实事件状态投影 · 等待 / 处理 / 回复 / 校验';
  txt(g,b,76,1220,39,C.muted,700);
}
