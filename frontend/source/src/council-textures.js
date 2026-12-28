// 同一个漫画场景的另一组屏幕贴图。仅消费本地离线会议 API 的快照。
// 不生成价量序列，不推断缺失数据，不展示或仿制交易所下单界面。
import {LIFECYCLE_MODE,lifecycleSummary} from './lifecycle.js';
import { say, GATES, VERDICT } from './council-words.js';
const UI = 'UI,"PingFang SC","Noto Sans SC",sans-serif';
const MONO = '"SF Mono",Menlo,Consolas,monospace';
const C = {bg:'#15131f', card:'#221e2e', border:'#403547', paper:'#f5e8ce', muted:'#baa893', dim:'#84776e', a:'#80bdfd', b:'#b9afff', c:'#f4a05d', yellow:'#f2d38a', teal:'#85cfb7', red:'#f0a2aa'};
export const ROLES = ['A','B','C'];
const ROLE = {A:{label:'分析员', color:C.a}, B:{label:'复核员',color:C.b}, C:{label:'裁决员', color:C.c}};
const LEVEL = {idle:-1,snapshot:0,A:1,B:2,C:3,lifecycle:3,validation:4,finished:5,error:5};
const eLevel = e => e?.role && ROLES.includes(e.role) ? LEVEL[e.role] : e?.phase==='snapshot'?0:e?.phase==='validation'?4:5;
const clean=v=>v==null||v===''?'—':String(v).replace(/[\u0000-\u001f\u007f]/g,' ').slice(0,260);
const num=v=>v==null||v===''||!Number.isFinite(Number(v))?'—':Number(v).toLocaleString('en-US',{maximumFractionDigits:4});
const pct=v=>v==null||v===''||!Number.isFinite(Number(v))?'—':(Number(v)>=0?'+':'')+Number(v).toFixed(2)+'%';
export function visibleCouncil(s, phase='idle') {
  const level = LEVEL[phase]??-1;
  const lifecycle=s?.mode===LIFECYCLE_MODE,archive=s?.mode==='ARCHIVE_RECORD';const events=Array.isArray(s?.events)?(archive||lifecycle?s.events:s.events.filter(e=>eLevel(e)<=level)):[];
  const market=level>=0?s?.market:null, result=level>=4?s?.result:null;
  const latest=events.at(-1),position=lifecycle?latest?.lifecycle??null:null;
  const roleStates=Object.fromEntries(ROLES.map(role=>{
    if(lifecycle){const mood=position?.moods?.[role]??'attentive',label=({attentive:'观察',calm:'沉静',skeptical:'审慎',thoughtful:'思考',eager:'雀跃',satisfied:'欣慰',relieved:'释然',uneasy:'担忧',tense:'紧张',startled:'吃惊',disappointed:'失落'})[mood]??'观察';return [role,{role,last:position?latest:null,label,text:position?'状态反应 · '+label:'等待事件',active:false,done:false,error:false}];}
    const es=events.filter(e=>e.role===role), last=es.at(-1);
    const isError=last?.phase?.endsWith('_error'), isResult=last?.phase?.endsWith('_result'), isStart=last?.phase?.endsWith('_start');
    return [role,{role,last,label:isError?'没回话':isResult?'说完了':isStart?'在看':phase==='finished'||phase==='error'?'没轮到':'等着',text:last?say(last):(phase==='finished'||phase==='error'?'没轮到。':'还没轮到。'),active:phase===role && !!last&&!isError&&(!archive||events.at(-1)?.role===role),done:!!isResult,error:!!isError}];
  }));
  return {phase,level,events,market,screen:s?.live??market,result,roleStates,latest:events.at(-1), scenario:s?.scenario, run:s?.runId, state:s?.state,mode:s?.mode,position,archive:s?.archive};
}
function rect(g,x,y,w,h,color,r=0) {g.fillStyle=color;g.beginPath();g.roundRect(x,y,w,h,r);g.fill();}
function rule(g,x,y,w,color=C.border,h=3) {g.fillStyle=color;g.fillRect(x,y,w,h);}
function txt(g,s,x,y,z=38,color=C.paper,weight=600,align='left',mono=false) {g.font=`${weight} ${z}px ${mono?MONO:UI}`;g.fillStyle=color;g.textAlign=align;g.textBaseline='alphabetic';g.fillText(clean(s),x,y);}
function wrap(g,s,x,y,width,z=40,color=C.paper,lines=3,gap=1.37,w=500) {
  g.font=`${w} ${z}px ${UI}`;g.textAlign='left';g.fillStyle=color;g.textBaseline='alphabetic';
  let arr=[],buf='';for(const ch of [...clean(s)]) {if(buf&&g.measureText(buf+ch).width>width){arr.push(buf);buf=ch;}else buf+=ch;}if(buf)arr.push(buf);if(arr.length>lines){arr=arr.slice(0,lines);let end=arr[lines-1];while(end&&g.measureText(end+'…').width>width)end=end.slice(0,-1);arr[lines-1]=end+'…';}
  arr.forEach((a,i)=>g.fillText(a,x,y+i*z*gap)); return y+arr.length*z*gap;
}
const phaseLabel=p=>({idle:'还没开会',snapshot:'看看行情',A:'能不能买',B:'亏得起吗',C:'到底买不买',validation:'过四道关',lifecycle:'持仓状态',finished:'散会',error:'先停一停'})[p]??'等待';
function heading(g,w,p,x=64,y=70){txt(g,'凌晨决议',x,y,35,C.yellow,800);txt(g,'三人小会',w-x,y,31,C.teal,700,'right');rule(g,x,y+20,w-2*x);}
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
  const m=v.screen,col=m?.dir>0?C.teal:m?.dir<0?C.red:C.yellow;txt(g,m?.symbol??'等行情',x,y,v.mode==='ARCHIVE_RECORD'?40:48,C.paper,800);
  txt(g,num(m?.price),w-x,y,m?.dir?84:64,col,700,'right',true);
  txt(g,m?(m.move5!=null?'5 分钟 '+pct(m.move5):'4 小时 '+pct(m.change4h)):'',x,y+60,38,(m?.move5??m?.change4h)<0?C.red:C.teal,700);
}
function candles(g,m,x,y,w,h){
  const rows=Array.isArray(m?.candles)?m.candles.filter(q=>q&&q.open!=null&&q.close!=null&&q.high!=null&&q.low!=null&&[q.open,q.close,q.high,q.low].every(v=>Number.isFinite(Number(v)))):[];
  if(!rows.length){rect(g,x,y,w,h,C.card,20);txt(g,m?.kind?'没有逐根行情，未补造':'还没翻开',x+w/2,y+h/2+10,36,C.dim,600,'center');return;}
  const hi=Math.max(...rows.map(q=>+q.high));const lo=Math.min(...rows.map(q=>+q.low));const range=Math.max((hi-lo), Math.abs(hi)*1e-6,1e-8), py=n=>y+45+(hi-n)/range*(h-115);
  rect(g,x,y,w,h,C.card,20);
  for(let i=0;i<4;i++)rule(g,x+26,y+45+i*(h-115)/3,w-52,C.border,2);
  const bw=Math.min(82,w/rows.length*.66);rows.forEach((q,i)=>{const mid=x+(i+.5)*w/rows.length;const same=+q.open===+q.close;const col=same?C.yellow:+q.close>+q.open?C.teal:C.red;
    g.strokeStyle=col;g.lineWidth=Math.max(2.5,Math.min(8,bw*.16));g.beginPath();g.moveTo(mid,py(+q.high));g.lineTo(mid,py(+q.low));g.stroke();
    rect(g,mid-bw/2,Math.min(py(+q.open),py(+q.close)),bw,Math.max(rows.length>6?3:6,Math.abs(py(+q.open)-py(+q.close))),col,4);
    if(q.period)txt(g,q.period,mid,y+h-24,34,C.muted,600,'center');});
  if(m.dir!=null){const Y=py(Math.min(hi,Math.max(lo,+m.price))),c=m.dir>0?C.teal:m.dir<0?C.red:C.yellow;g.save();g.setLineDash([10,9]);g.strokeStyle=c;g.lineWidth=3;g.beginPath();g.moveTo(x+20,Y);g.lineTo(x+w-20,Y);g.stroke();g.restore();}
  txt(g, num(hi),x+25,y+35,23,C.muted,500,'left',true);txt(g,num(lo),x+25,y+h-62,23,C.muted,500,'left',true);
}
function resultBlock(g,v,x,y,w,h){
  const r=v.result, final=v.phase==='finished'||v.phase==='error';
  const vs=Array.isArray(r?.validation)?r.validation:v.events.filter(e=>e.phase==='validation'&&e.layer!=null);
  rect(g,x,y,w,h,C.card,18);
  if(!r&&!vs.length){
    txt(g,final?'没走到四道关':'四道关',x+30,y+70,52,C.paper,800);
    return;
  }
  txt(g,r&&final?(VERDICT[r.outcome]??'散会。'):'四道关',x+30,y+72,58,r&&final?C.yellow:C.paper,800);
  for(let i=1;i<=4;i++){
    const item=vs.find(q=>+q.layer===i), yy=y+160+(i-1)*72, bad=item?.status==='REJECTED';
    txt(g,GATES[i-1],x+30,yy,42,item?C.paper:C.dim,600);
    txt(g,!item?(final&&r?.archive&&r.outcome==='STOPPED'&&i===4?'中止':'—'):bad?'×':'√',x+w-32,yy+4,bad?64:52,!item?C.dim:bad?C.red:C.teal,800,'right');
  }
  rule(g,x+24,y+415,w-48);
  if(final&&r)txt(g,'下单 '+clean(r.orders)+'   成交 '+clean(r.fills)+(r.archive?'   未使用资金':'   余额 '+num(r.balance)),x+30,y+495,46,C.paper,700);
}

function lifecycleDevice(g,v,W,H){
 g.fillStyle=C.bg;g.fillRect(0,0,W,H);
 const m=v.position?lifecycleSummary(v.position):null,x=W*.062;
 txt(g,'凌晨决议 · 持仓记录',x,H*.057,Math.min(W*.043,58),C.paper,800);
 txt(g,'合成记录 · 不交易',W-x,H*.098,Math.min(W*.027,38),C.muted,700,'right');
 rule(g,x,H*.12,W-2*x);
 wrap(g,m?.label??'等待记录',x,H*.20,W-2*x,Math.min(W*.052,86),C.yellow,2,1.16,800);
 const signed=n=>n==null?'—':(n>0?'+':'')+n.toFixed(2);
 [['浮动净盈亏 · USDT',m?.unrealized],['累计已实现 · USDT',m?.realized]].forEach(([label,value],i)=>{
   const y=H*(.34+i*.22),c=value==null?C.dim:value>0?C.teal:value<0?C.red:C.muted;
   rect(g,x,y,W-2*x,H*.18,C.card,17);txt(g,label,x*1.4,y+H*.054,Math.min(W*.035,48),C.muted,600);
   txt(g,signed(value),W-x*1.4,y+H*.14,Math.min(W*.077,H*.075),c,800,'right',true);
 });
 txt(g,'剩余数量 '+(m?.qty??'—')+(m?.pendingQty?' · 待成交 '+m.pendingQty:''),x,H*.83,Math.min(W*.038,52),C.paper,700);
 wrap(g,m?.note??'只读合成事件；不交易。',x,H*.9,W-2*x,Math.min(W*.025,H*.034),C.muted,2,1.2,500);
 return g.canvas;
}

// 没信号的屏。四张噪点轮着错位铺，不闪白。
let snowTiles=null;
export function councilSnow(g,W,H,tick,words=''){
  snowTiles??=[1,2,3,4].map(n=>{const c=document.createElement('canvas');c.width=c.height=96;const q=c.getContext('2d'),d=q.createImageData(96,96);let r=n*7919;for(let i=0;i<96*96;i++){r=(r*1103515245+12345)&0x7fffffff;const v=(r>>16&255)/255,l=.08+.62*v*v;d.data.set([l*225,l*214,l*236,255],i*4);}q.putImageData(d,0,0);return c;});
  g.save();g.imageSmoothingEnabled=false;const S=W>1500?900:760,ox=(tick*331)%S,oy=(tick*517)%S,c=snowTiles[((tick%4)+4)%4];
  for(let y=-oy;y<H;y+=S)for(let x=-ox;x<W;x+=S)g.drawImage(c,x,y,S,S);
  const by=((tick*.043)%1)*H;g.fillStyle='rgba(20,14,28,.42)';g.fillRect(0,by,W,H*.11);g.restore();
  if(words){const w=W*.44,h=H*.25;g.fillStyle=C.bg;g.fillRect(W/2-w/2,H*.34,w,h);txt(g,words,W/2,H*.34+h*.66,H*.13,C.yellow,900,'center');}
}
// 手机垫在他们脚下，字多了是噪声：只留一个大数。
function lifecyclePhone(g,v,W,H){
 const m=v.position?lifecycleSummary(v.position):null,n=m?.unrealized??m?.realized,q=n==null?null:n>0?C.teal:n<0?C.red:C.muted;
 g.fillStyle=C.bg;g.fillRect(0,0,W,H);
 if(q){g.save();g.globalAlpha=.13;g.fillStyle=q;g.fillRect(0,0,W,H);g.restore();}
 txt(g,m?.unrealized!=null?'还在桌上':m?.realized!=null?'已经落袋':'合成记录 · 不交易',W/2,300,74,C.muted,700,'center');
 txt(g,n==null?'—':(n>0?'+':'')+n.toFixed(2),W/2,560,230,q??C.dim,900,'center',true);
}
export function councilPhone(g,s,phase='idle'){
  const v=visibleCouncil(s,phase), W=1170, H=2532;
  if(v.mode===LIFECYCLE_MODE)return lifecyclePhone(g,v,W,H);
  g.clearRect(0,0,W,H);rect(g,0,0,W,H,C.bg,150);
  rect(g,W/2-130,45,260,65,'#08080d',33);
  txt(g,v.screen?.dir!=null?new Date().toTimeString().slice(0,5):'03:07',110,98,42,C.paper,800);txt(g,'87%',W-95,98,40,C.paper,700,'right');
  heading(g,W,v,62,205);txt(g,phaseLabel(phase),62,325,70,C.paper,800);
  rule(g,62,365,W-124);
  topQuote(g,v,W,62,450);
  // 两根 K 线来自真实 fixture 的 4H 和 1D；禁止补出逐时序列。
  candles(g,v.screen,62,548,W-124,400);
  txt(g,'会议记录',62,1024,48,C.paper,800);
  ROLES.forEach((r,i)=>roleCard(g,v,r,62,1070+i*266,W-124,244,true));
  if(v.level>=4)resultBlock(g,v,62,1878,W-124,560);
  else {rect(g,62,1878,W-124,560,C.card,20);txt(g,'刚刚说到',92,1955,40,C.muted,600);wrap(g,v.latest?say(v.latest):'等人到齐。',92,2075,W-184,76,C.paper,4,1.35);}
  rect(g,W/2-190,2480,380,12,C.paper,5);
}
export function councilMonitor(g,s,phase='idle'){
  const W=1080,H=1920,v=visibleCouncil(s,phase),m0=v.screen?.move5!=null;
  if(v.mode===LIFECYCLE_MODE)return lifecycleDevice(g,v,W,H);
  g.fillStyle=C.bg;g.fillRect(0,0,W,H);heading(g,W,v,54,86);
  txt(g,v.mode==='ARCHIVE_RECORD'?(v.screen?.kind==='historical'?'历史收盘':'虚构行情'):m0?'现在':'今晚的行情',54,184,58,C.paper,800);txt(g,phaseLabel(phase),W-54,186,37,C.yellow,700,'right');
  topQuote(g,v,W,54,280);
  candles(g,v.screen,54,395,W-108,720);
  const m=v.screen;
  const stats=[m?.move5!=null?['5 分钟',pct(m.move5)]:['4 小时',pct(m?.change4h)],m?.move24!=null?['24 小时',pct(m.move24)]:['1 天',pct(m?.change1d)],['买一',num(m?.bid)],['卖一',num(m?.ask)]];
  stats.forEach(([k,n],i)=>{const x=54+(i%2)*494,y=1162+Math.floor(i/2)*172;rect(g,x,y,478,155,C.card,16);txt(g,k,x+24,y+49,36,C.muted,600);txt(g,n,x+24,y+117,50,C.paper,700,'left',true);});
  rule(g,54,1518,W-108);
  txt(g,'看懂了再动。',54,1650,96,C.paper,800);
  txt(g,'没看懂，就别动。',54,1780,60,C.muted,600);
  return g.canvas;
}
export function councilLaptop(g,s,phase='idle',actorCanvases=[]){
  const W=2048,H=1280,v=visibleCouncil(s,phase);
  if(v.mode===LIFECYCLE_MODE){lifecycleDevice(g,v,W,H);return;}
  g.fillStyle=C.bg;g.fillRect(0,0,W,H);
  heading(g,W,v,76,95);txt(g,'三个角色，一次会议',76,213,74,C.paper,800);
  txt(g,phaseLabel(phase),W-76,210,47,C.yellow,700,'right');
  const positions=[{r:'A',i:0},{r:'C',i:1},{r:'B',i:2}];
  positions.forEach(({r,i})=>{
    const x=76+i*650, w=594, y=292;
    roleCard(g,v,r,x,y,w,310,false);
    rect(g,x,y+340,w,466,C.card,20);
    if(v.level<=0&&actorCanvases[i]){
      const a=actorCanvases[i], k=Math.min(440/a.width,350/a.height);
      g.drawImage(a,x+(w-a.width*k)/2,y+374+(350-a.height*k)/2,a.width*k,a.height*k);
      txt(g,{A:'DeepSeek',B:'Codex',C:'Claude'}[r],x+w/2,y+770,40,C.paper,700,'center');
    }else{
      const rr=v.roleStates[r];
      txt(g,rr.label,x+w/2,y+606,112,rr.last?ROLE[r].color:C.dim,800,'center');
    }
  });
  rule(g,76,1145,W-152);
  const b=v.level>=5&&v.result?(VERDICT[v.result.outcome]??'散会。')+'下单 '+clean(v.result.orders)+'，成交 '+clean(v.result.fills):v.latest?say(v.latest):'买不买？先开个会。';
  txt(g,b,76,1220,39,C.muted,700);
}
