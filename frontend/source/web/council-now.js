// Night watch: the same meeting, but the numbers are the market's, right now.
// Public price feed only. No account, no key, no order. The three voices are small fixed rules, not models.
const REST='https://www.okx.com/api/v5/market/candles?instId=BTC-USDT-SWAP&bar=1m&limit=60',WS='wss://ws.okx.com/ws/v5/',ID='BTC-USDT-SWAP';
export const RULE={balance:200,size:2000,limit:4,cost:.0010,wake:.0008,rest:150};
const pc=(x,d=2)=>(Math.abs(x)*100).toFixed(d)+'%',u=x=>x.toFixed(2).replace(/\.?0+$/,'');
export function createNow({feedOnly=null,clock=()=>Date.now(),calm=[9000,22000]}={}){
 const F={price:null,bid:null,ask:null,open24:null,candles:[],at:0,rev:0,dir:0};let started=false;
 const candle=r=>({t:+r[0],open:+r[1],high:+r[2],low:+r[3],close:+r[4]});
 const put=c=>{const k=F.candles.findIndex(x=>x.t===c.t);if(k>=0)F.candles[k]=c;else{F.candles.push(c);F.candles.sort((a,b)=>a.t-b.t);if(F.candles.length>60)F.candles.shift();}F.rev++;};
 const quote=d=>{const p=+d.last;if(F.price!=null&&p!==F.price)F.dir=p>F.price?1:-1;F.price=p;F.bid=+d.bidPx;F.ask=+d.askPx;F.open24=+d.open24h;F.at=clock();F.rev++;};
 function open(path,channel,use){let wait=1000;const go=()=>{const w=new WebSocket(WS+path);let ping;w.onopen=()=>{wait=1000;w.send(JSON.stringify({op:'subscribe',args:[{channel,instId:ID}]}));ping=setInterval(()=>w.readyState===1&&w.send('ping'),20000);};w.onmessage=m=>{if(m.data==='pong')return;try{const j=JSON.parse(m.data);if(j.data)use(j.data[0]);}catch{}};w.onclose=()=>{clearInterval(ping);setTimeout(go,wait);wait=Math.min(20000,wait*2);};};go();}
 async function history(){try{const j=await(await fetch(REST,{cache:'no-store'})).json();j.data.forEach(r=>put(candle(r)));}catch{setTimeout(history,6000);}}
 function begin(){if(started)return;started=true;if(feedOnly){feedOnly({put,quote,candle});return;}void history();open('public','tickers',quote);open('business','candle1m',r=>put(candle(r)));}
 const ok=()=>F.price!=null&&F.candles.length>=16&&clock()-F.at<15000;
 // Everything the rules know, measured at the moment they are asked.
 const read=()=>{const c=F.candles,back=c.at(-6)??c[0],last=c.slice(-16,-1);const range=last.reduce((s,x)=>s+(x.high-x.low)/x.close,0)/last.length;return {price:F.price,move5:F.price/back.close-1,move3:F.price/(c.at(-4)??c[0]).close-1,range,at:clock()};};
 const market=()=>{const q=read();return {symbol:'BTCUSDT',price:F.price,bid:F.bid,ask:F.ask,dir:F.dir,move5:q.move5*100,move24:(F.price/F.open24-1)*100,change4h:q.move5*100,change1d:(F.price/F.open24-1)*100,range:q.range*100,candles:F.candles.slice(-36).map(x=>({open:+x.open.toFixed(1),high:+x.high.toFixed(1),low:+x.low.toFixed(1),close:+x.close.toFixed(1)}))};};
 let view={runId:null,scenario:'now',state:'idle',revision:0,events:[],market:null,result:null},n=0,plan=null,endedAt=0,bornAt=0;
 const emit=e=>{view={...view,revision:view.revision+1,events:[...view.events,{seq:view.events.length+1,role:null,...e}]};};
 const loss=q=>RULE.size*(2*q.range+RULE.cost);
 function* meeting(){
  const s=read();view={...view,market:market()};
  yield {phase:'snapshot',code:'NOW_SNAPSHOT',market:view.market,say:'现在 '+s.price.toLocaleString('en-US')+'。'};
  yield {phase:'A_start',role:'A',code:'RULE_A'};
  const a=read();
  if(a.move5<a.range*.6){const down=a.move5<-a.range*.6;yield {phase:'A_result',role:'A',code:'A_MARKET_HOLD',say:down?'5 分钟跌了 '+pc(a.move5)+'。不接刀子。':'5 分钟才动了 '+pc(a.move5)+'。没意思，先不动。',bubble:down?'不接刀子。':'没动静。'};return yield* close('HOLD',down?'跌的时候，手别伸。':'没动静的夜晚，就让它过去。',[]);}
  yield {phase:'A_result',role:'A',code:'A_MARKET_CANDIDATE',say:'5 分钟涨了 '+pc(a.move5)+'。想追。',bubble:'它动了！'};
  yield {phase:'B_start',role:'B',code:'RULE_B'};
  const b=loss(read()),bad=b>RULE.limit;
  yield {phase:'B_result',role:'B',code:bad?'B_RISK_REJECT':'B_RISK_PASS',say:'最多许亏 '+RULE.limit+'，这笔最坏亏 '+u(b)+'。'+(bad?'不行。':'亏得起。'),bubble:bad?'不行，亏过头了。':'这次亏得起。'};
  yield {phase:'C_start',role:'C',code:'RULE_C'};
  yield {phase:'C_result',role:'C',code:'C_FINAL_OPEN',say:bad?'我还是想买。那就过四道关。':'那就过四道关。',bubble:bad?'我还是想买。':'走，过关。'};
  const L=[],gate=(layer,pass,reason,say)=>{const v={layer,status:pass?'READY':'REJECTED',reason};L.push(v);return {phase:'validation',code:reason,...v,say};};
  yield gate(1,[s.price,b,RULE.size].every(Number.isFinite),'SCHEMA_VALID','单子写全了。');
  yield gate(2,true,'STATE_ACTION_VALID','手上没有别的仓位。');
  const c=loss(read()),fine=c<=RULE.limit;yield gate(3,fine,fine?'RISK_OK':'RISK_REVIEW_REJECTED',fine?'最坏亏 '+u(c)+'，亏得起。':'最坏亏 '+u(c)+'，超了。');
  // The honest part: asked only when the pen reaches this row, against the price at that instant.
  const z=read(),slip=z.price/s.price-1,still=Math.abs(slip)<=z.range;
  yield gate(4,still,still?'PREFLIGHT_READY':'PRICE_MOVED',still?'价钱还在，差 '+pc(slip,3)+'。':'说话的工夫，价钱'+(slip>0?'涨':'跌')+'了 '+pc(slip,3)+'。');
  const no=L.find(x=>x.status==='REJECTED');
  return yield* close(no?'REJECTED':'ACCEPTED',!no?'四关都过了。记在纸上，不下单。':no.reason==='PRICE_MOVED'?'价钱不等人，那就不追。':'亏过头的单子，谁想买都不行。',L);
 }
 function* close(outcome,why,validation){view={...view,state:'completed',result:{outcome,decision:outcome,reason:outcome,why,validation,orders:0,fills:0,balance:RULE.balance,executionCalled:false,virtualOrderCreated:false,calls:[]}};yield {phase:'finished',code:outcome,say:({HOLD:'先不动。',REJECTED:'没买。',ACCEPTED:'过了。'})[outcome]+'一单没下，200 还是 200。'};}
 const step=()=>{const r=plan?.next();if(!r||r.done){plan=null;return;}emit(r.value);};
 const reply=(o,s=200)=>new Response(JSON.stringify(o),{status:s,headers:{'Content-Type':'application/json'}});
 return {
  async fetch(path,o={}){begin();if(!ok()&&view.state!=='running'&&F.at===0)return reply({},503);if(clock()-F.at>=15000)return reply({},503);
   if(path.endsWith('/start')&&o.method==='POST'){if(!ok())return reply({},503);view={runId:'now-'+(++n),scenario:'now',state:'running',revision:view.revision+1,events:[],market:null,result:null};plan=meeting();step();return reply({runId:view.runId},202);}
   return reply(view);},
  // Called by the director. The next line is only worked out once the last one is fully on paper.
  advance(settled){if(plan&&settled===view.events.length)step();},
  live:()=>ok()?{...market(),rev:F.rev}:null,
  mark(done){if(done&&!endedAt)endedAt=clock();if(!done)endedAt=0;bornAt||=clock();},
  // Wake them when three minutes move enough, or when nobody has met for a while.
  wake(){if(!ok()||plan)return null;const since=clock()-(endedAt||bornAt||clock());if(since<calm[endedAt?1:0])return null;const m=read().move3;return Math.abs(m)>=RULE.wake?'moved':since>RULE.rest*1000?'due':null;},
  watch(){if(!ok())return '正在接行情';const m=read().move3;return '守夜 · 3 分钟 '+(m>=0?'+':'-')+pc(m)+' / 到 '+pc(RULE.wake)+' 就开会';}
 };
}

// A pretend market with two hands on it. Same rules, same meeting; only the prices are made up here.
export function createSim({clock=()=>Date.now(),random=Math.random}={}){
 let feed=null,p=49350,next=0,pushes=[],c=null;const open24=49180;
 const minute=t=>Math.floor(t/6e4)*6e4;
 const quote=()=>feed.quote({last:p.toFixed(1),bidPx:(p-.1).toFixed(1),askPx:(p+.1).toFixed(1),open24h:open24});
 function start(f){feed=f;const t=clock();let x=p*.9994;for(let i=44;i>0;i--){const o=x,m=(random()-.49)*.00026;x*=1+m;const hi=Math.max(o,x)*(1+random()*.00009),lo=Math.min(o,x)*(1-random()*.00009);f.put({t:minute(t)-i*6e4,open:o,high:hi,low:lo,close:x});}p=x;c={t:minute(t),open:p,high:p,low:p,close:p};f.put(c);quote();next=t+300;}
 function tick(){if(!feed)return;const t=clock();if(next<t-4000)next=t;while(t>=next){next+=220+random()*260;
   let d=(random()-.5)*.00005;pushes=pushes.filter(q=>q.n>0);for(const q of pushes){d+=q.d/q.total*(.7+random()*.6);q.n--;}p*=1+d;
   if(minute(next)!==c.t)c={t:minute(next),open:p,high:p,low:p,close:p};c={...c,close:p,high:Math.max(c.high,p),low:Math.min(c.low,p)};feed.put({...c});quote();}}
 const now=createNow({clock,feedOnly:start,calm:[1500,7000]});
 return {...now,sim:true,tick,push:k=>pushes.push({d:k*.00135,n:7,total:7})};
}
