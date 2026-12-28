import {councilFetch,recordedMode,nowMode,archiveMode,archiveId,lifecycleMode,lifecycleScenario,now as watch} from './council-transport.js';
import {lifecycleSummary} from '../src/lifecycle.js';
import {SCENES,CLOSING_LINE,stageLine} from '../src/lifecycle-stage.js';
import {scene} from '../src/main.js';
import {say,bubble as bubbleLine,GATES,VERDICT,WHY} from '../src/council-words.js';
import {createSound,renderFoley} from './council-sound.js';
import {pageIsSettled, pageNeedsVisible, shouldRenderEventFrame, advanceSceneClock} from './council-gate.js';
const $=s=>document.querySelector(s), root=document.documentElement, body=document.body;
const idleNotice=lifecycleMode?'挑一份持仓记录，观察三人的状态反应。':archiveMode?'档案回场 · 等待原记录复演。':'挑一个夜晚，按「开会」。';
const $start=$('#start'), $scenario=$('#scenario'), $receipt=$('#receipt'), $details=$('#details'), $bubble=$('#bubble');
const mobileUI=matchMedia('(max-width:740px)'), $more=$('#more-panel'), $moreToggle=$('#more-toggle');
const Q=new URLSearchParams(location.search), bounded=(n,a,b)=>Math.min(b,Math.max(a,n));
const eventFrames=Q.get('frames')==='event', manualReview=Q.get('review')==='1';let stepRequested=false;
const perfDpr=Q.has('dpr')?bounded(Number(Q.get('dpr'))||1,.25,1.5):null, perfFps=Q.has('fps')?bounded(Number(Q.get('fps'))||30,1,30):null;
const motion=matchMedia('(prefers-reduced-motion: reduce)').matches;
const chapter={
 idle:['00','PROLOGUE / 序幕','凌晨，灯还亮着'],
 snapshot:['01','THE TABLE / 行情','今晚的行情'],
 A:['02','THE PITCH / 提议','这笔能不能买'],
 B:['03','THE DOUBT / 复核','等等，再算一遍'],
 C:['04','THE CALL / 裁决','到底买不买'],
 lifecycle:['04','POSITION / 持仓','持仓记录'],
 validation:['05','FOUR GATES / 四道关','一道一道过'],
 finished:['06','DAWN / 散会','天亮了'],
 error:['!','PAUSED / 暂停','先停一停']
};
const aliases=archiveMode||lifecycleMode?{A:'市场分析员',B:'风险复核员',C:'最终裁决员'}:{A:'DeepSeek',B:'Codex',C:'Claude'};
const sound=createSound($('#sound'));if(window.__trace)window.__renderFoley=renderFoley;
let S=null, mode='静帧', frameTime=0, t=0, currentRun=null, backend=null, presented=[], shownSeq=0, phase='idle', connected=false, requesting=false, complete=false, closing=false, eventAt=0, eventUntil=0, epoch=0, pollBusy=false, nextPoll=0, lastDraw=0, renderKey='', startTime=0, lastPulse=0, sizeKey='', toastTimer=null;
let archiveAutoPending=archiveMode, firstPoll=true, skipExisting=false, bootReady=false, renderedSeq=0, renderedPhase='idle', propInfo=null, settledSeq=-1, sceneClock=0, clockLastMs=null, stageClock=0;
let sceneDpr=perfDpr??Math.min(devicePixelRatio||1, matchMedia('(max-width:740px)').matches?1.2:1), drawn=0, frameSum=0, frameN=0;
const phaseFor=e=>e.phase==='lifecycle_result'?'lifecycle':e.role||e.phase;
const dur=e=>motion?300:e.phase==='lifecycle_result'?600:e.phase==='snapshot'?2800:e.phase.endsWith('_start')?1350:e.phase.endsWith('_result')?1900:e.phase.endsWith('_error')?1900:e.phase==='validation'?(e.status==='REJECTED'?500:240):e.phase==='finished'?5500:1100;
const format=n=>{const q=Number(n);return n!=null&&n!==''&&Number.isFinite(q)?q.toLocaleString('en-US',{maximumFractionDigits:2,minimumFractionDigits:2}):'—'};
const text=(id,s)=>{$(id).textContent=s??''};
const positionStrip=$('#position-strip');
function showPosition(state){
 if(!lifecycleMode)return;
 positionStrip.hidden=!state;
 if(!state)return;
 const v=lifecycleSummary(state),signed=n=>n==null?'—':(n>0?'+':'')+n.toFixed(2);
 text('#position-label',v.label);text('#position-qty','余 '+v.qty+(v.pendingQty?' · 待成交 '+v.pendingQty:''));
 for(const [id,n] of [['#position-unrealized',v.unrealized],['#position-realized',v.realized]]){text(id,signed(n));$(id).dataset.sign=n==null?'unknown':n>0?'positive':n<0?'negative':'flat';}
 positionStrip.dataset.status=v.status;
}

function toast(s){const el=$('#toast');el.textContent=s;el.hidden=false;clearTimeout(toastTimer);toastTimer=setTimeout(()=>el.hidden=true,3200)}
// Same actual controls move to the compact mobile drawer; never create duplicate
// selects or shadow state. Returning to desktop restores their original positions.
const compactItems=[['.selector','#more-options'],['.mast-right','#more-status'],['#detail-toggle','#more-details'],['.control>.footnote','#more-explainer']].map(([selector,target])=>{
 const node=$(selector), marker=document.createComment('desktop '+selector);
 node.before(marker);return {node,marker,target:$(target)};
});
function closeMore(restore=false){
 $more.hidden=true;$moreToggle.setAttribute('aria-expanded','false');
 if(restore&&mobileUI.matches)$moreToggle.focus();
}
function openMore(){
 if(!mobileUI.matches)return;
 $details.hidden=true;$('#detail-toggle').setAttribute('aria-expanded','false');
 $more.hidden=false;$moreToggle.setAttribute('aria-expanded','true');$('#more-close').focus();
}
function layoutControls(){
 closeMore();
 for(const {node,marker,target} of compactItems)if(mobileUI.matches)target.append(node);else marker.after(node);
 body.classList.toggle('compact-mobile',mobileUI.matches);updateControls();
}
function clearReceipt(){
 complete=false;closing=false;body.dataset.complete='false';$receipt.hidden=true;$('#read-record').hidden=true;
 for(const id of ['#receipt-outcome','#receipt-orders','#receipt-fills','#receipt-balance','#receipt-reason'])text(id,'—');
 $('#receipt-validations').replaceChildren();
}
function clearRun(runId=null){
 body.classList.add('scene-reset');closeMore();
 clockLastMs=null;currentRun=runId;skipExisting=false;stepRequested=false;renderedSeq=0;settledSeq=-1;propInfo=null;body.classList.remove('text-expanded');$('#read-text').setAttribute('aria-expanded','false');$('#read-text').textContent='读文字';$details.hidden=true;$('#detail-toggle').setAttribute('aria-expanded','false');renderedPhase='idle';backend=null;presented=[];shownSeq=0;phase='idle';eventAt=eventUntil=0;startTime=performance.now();
 clearReceipt();showPosition(null);$bubble.hidden=true;$('#events').replaceChildren();$('#market').hidden=true;text('#live-call',idleNotice);text('#phase',chapter.idle[2]);text('#ch-num',chapter.idle[0]);text('#ch-label',chapter.idle[1]);
 text('#run-ref',runId?'编号 '+runId.slice(0,8):'尚未开会');
 text('#replay-status','尚无事件');body.dataset.runId=runId||'';body.dataset.phase='idle';body.dataset.state='idle';body.dataset.renderMode=mode;
 document.querySelectorAll('.steps li').forEach(el=>el.className='');
 renderKey='';S?.setCouncil?.(null,'idle');t=0;
}
function setConnected(v){
 const was=connected;connected=v;body.classList.toggle('offline',!v);text('#connection',v?(lifecycleMode?'离线持仓':archiveMode?'档案回场':nowMode?(watch.sim?'模拟行情':'实时行情'):recordedMode?'回放':'本地开会'):'连接中断');
 if(!v){
   if(!was&&body.dataset.state==='offline')return;
   clockLastMs=null;body.classList.add('scene-reset');body.dataset.state='offline';text('#backend-status','连接中断 · 暂停回放');text('#replay-status','等连上再继续');
   clearReceipt();showPosition(null);$bubble.hidden=true;$('#market').hidden=true;text('#live-call','连接断了，先停在这一幕。');text('#cinema-chapter','连接中断');text('#cinema-line','先停在这一幕');propInfo=null;settledSeq=-1;S?.setCouncil?.(null,'idle');renderKey='';
 }else if(!was && presented.length){
 const e=presented.at(-1),m=backend?.market;showPosition(e?.lifecycle);text('#cinema-chapter',chapter[phase]?.[0]+' / '+chapter[phase]?.[2]);text('#cinema-line',lifecycleMode&&(e.lifecycle||e.phase==='finished')?(e.phase==='finished'?CLOSING_LINE:stageLine(e.lifecycle)):say(e,backend?.result));text('#live-call',say(e,backend?.result));
 if(m&&presented.some(x=>x.phase==='snapshot')){$('#market').hidden=false;text('#market-symbol',m.symbol);text('#market-price',format(m.price));text('#market-change',(m.move5!=null?'5 分钟 ':'4 小时 ')+(Number(m.change4h)>=0?'+':'')+format(m.change4h)+'%');}
 if(e.role){$bubble.hidden=false;$bubble.dataset.anchor='false';$bubble.dataset.role=e.role;text('#bubble-role',aliases[e.role]);text('#bubble-text',bubbleLine(e));}
 eventAt=performance.now();eventUntil=eventAt+(manualReview?0:dur(e));settledSeq=-1;propInfo=null;renderKey='';
 }
}
function realPageReady(visible=phase){const requiresPage=pageNeedsVisible(presented.at(-1));return pageIsSettled({seq:shownSeq,phase:visible,info:propInfo,hasAnchors:!!S?.getPropAnchors,requireVisible:requiresPage&&!(lifecycleMode&&settledSeq===shownSeq),requireInk:requiresPage});}
function visualReady(){return !S||(settledSeq===shownSeq&&renderedSeq===shownSeq&&realPageReady());}
function updateControls(){
 const replaying=!!(currentRun&&!skipExisting&&!complete&&(['completed','error'].includes(backend?.state))&&!(backend?.state==='error'&&phase==='error'&&visualReady()&&shownSeq===backend.events.length));
 const busy=requesting||!!(currentRun&&!backend)||backend?.state==='running'||replaying;
 $start.disabled=!bootReady||!connected||busy;
 $scenario.disabled=!bootReady||!connected||busy;
 $start.innerHTML=lifecycleMode?(busy?'正在回放 <span>⋯</span>':'查看持仓演出 <span>→</span>'):requesting?'正在开会 <span>⋯</span>':backend?.state==='running'?'会议进行中 <span>⋯</span>':replaying?'正在开会 <span>⋯</span>':archiveMode?'观看本场 <span>→</span>':nowMode?'现在就开会 <span>→</span>':'开会 <span>→</span>';
 const physical=root.classList.contains('physical-scenery'), cleanMobile=mobileUI.matches;
 $('#read-text').hidden=cleanMobile?shownSeq===0:!physical;
 const recordAvailable=complete&&connected&&phase==='finished'&&!!backend?.result&&shownSeq===backend.events.length&&visualReady();
 $('#read-record').hidden=!(recordAvailable&&(cleanMobile||physical||$receipt.hidden));
 text('#mobile-progress',lifecycleMode?(complete?'记录已结束':phase==='lifecycle'?presented.at(-1)?.lifecycle?.label??'持仓记录':busy?'正在回放':'准备回放'):!connected?(bootReady?'连接中断':'准备开会'):requesting?'正在开会':complete&&phase==='finished'?'会议已结束':phase==='finished'?'整理记录':phase==='error'?'会议暂停':phase==='idle'?'准备开会':chapter[phase]?.[2]||'会议中');
 if(manualReview)$('#review-next').disabled=!bootReady||!connected||!backend?.runId||complete||skipExisting||shownSeq>=backend.events.length||!visualReady();
}
function updateBackendStatus(){
 if(!connected)return;
 const st=backend?.state||'idle';
 text('#backend-status',lifecycleMode?(st==='completed'?'合成记录已载入':'准备回放'):archiveMode?(st==='completed'?'归档记录已载入':'准备复演') : recordedMode?(st==='completed'?'记录在手':st==='error'?'记录异常':'等着开会'):(st==='running'?'本地校验运行中':st==='completed'?'本地校验已完成':st==='error'?'本地校验中断':'等待启动'));
 const n=backend?.events?.length||0;
 text('#replay-status',n?('画面记录 '+shownSeq+' / '+n):'尚无事件');
 body.dataset.state=st;if(skipExisting)text('#replay-status','上次会议已结束 · 可重新开会');updateControls();
}
function updateStage(e){
 phase=phaseFor(e); if(!chapter[phase]) phase='error';
 body.dataset.phase=phase;
 const [num,label,title]=chapter[phase];showPosition(e.lifecycle);text('#ch-num',num);text('#ch-label',label);text('#phase',title);
 text('#live-call',say(e,backend?.result));text('#cinema-chapter',num+' / '+title);text('#cinema-line',lifecycleMode&&(e.lifecycle||e.phase==='finished')?(e.phase==='finished'?CLOSING_LINE:stageLine(e.lifecycle)):say(e,backend?.result));settledSeq=-1;
 const m=backend?.market;
 if(m&&presented.some(x=>x.phase==='snapshot')){
   $('#market').hidden=false;text('#market-symbol',m.symbol);text('#market-price',format(m.price));text('#market-change',(m.move5!=null?'5 分钟 ':'4 小时 ')+(Number(m.change4h)>=0?'+':'')+format(m.change4h)+'%');
 }else $('#market').hidden=true;
 const b=e.role;
 $bubble.hidden=!b;
 if(b){$bubble.dataset.anchor='false';$bubble.dataset.role=b;text('#bubble-role',aliases[b]);text('#bubble-text',bubbleLine(e));$bubble.style.left='63%';$bubble.style.top='49%'}
 const stages=lifecycleMode?['snapshot','lifecycle','finished']:['snapshot','A','B','C','validation','finished'], active=stages.indexOf(phase), ever=new Set(presented.map(phaseFor));
 document.querySelectorAll('.steps li').forEach(el=>{
  const p=el.dataset.phase,i=stages.indexOf(p);
  el.className=p===phase?'active':ever.has(p)?'done':i<active?'skipped':'';
 });
 const li=document.createElement('li');li.dataset.seq=e.seq;li.dataset.phase=e.phase;li.dataset.role=e.role||'';li.setAttribute('data-testid','event');
 const header=document.createElement('b');header.textContent=String(e.seq).padStart(2,'0')+' · '+(e.role?aliases[e.role]:chapter[phase][2]);li.append(header,document.createTextNode(say(e,backend?.result)));if(e.code){const s=document.createElement('small');s.textContent=e.code;li.append(s)}$('#events').append(li);
 updateBackendStatus();renderKey='';
}
function revealReceipt(){
 if(complete||!connected||backend?.state!=='completed'||phase!=='finished'||!backend.result||shownSeq!==backend.events.length||!visualReady())return;
 const r=backend.result;complete=true;closing=false;
 if(r.lifecycle){
  const v=lifecycleSummary(r.position);text('#receipt-outcome',v.label);text('#receipt-reason',r.why);
  text('#receipt-orders',String(r.orders));text('#receipt-fills',String(r.fills));text('#receipt-balance',v.realized==null?'—':(v.realized>0?'+':'')+v.realized.toFixed(2));
  $('#receipt-validations').replaceChildren();$('#receipt').querySelector('h3').hidden=true;
  const labels=$('#receipt').querySelectorAll('.receipt-metrics span');['真实委托','真实成交','累计已实现 USDT'].forEach((x,i)=>labels[i].textContent=x);
  $receipt.hidden=root.classList.contains('physical-scenery')||mobileUI.matches;body.dataset.complete='true';$bubble.hidden=true;updateControls();renderKey='';return;
 }
 const outcome=VERDICT[r.outcome]||'散会。';
 text('#receipt-outcome',outcome);text('#receipt-reason',r.why||WHY[r.reason]||'一单没下。');
 text('#receipt-orders',String(r.orders??'—'));text('#receipt-fills',String(r.fills??'—'));text('#receipt-balance',format(r.balance));if(r.archive){const label=document.querySelector('.receipt-metrics div:last-child span');if(label)label.textContent='未使用资金';}
 const rows=$('#receipt-validations');rows.replaceChildren();
 const names=GATES;
 for(let i=1;i<=4;i++){
   const v=(r.validation||[]).find(x=>Number(x.layer)===i),li=document.createElement('li'),b=document.createElement('b'),s=document.createElement('small');b.textContent=i+' '+names[i-1];s.textContent=v?(v.status==='REJECTED'?'× 没过':'√ 过'):r.archive&&r.outcome==='STOPPED'&&i===4?'报价过期／中止，未核验价格':'没走到';li.append(b,s);rows.append(li)
 }
 const physical=root.classList.contains('physical-scenery');$receipt.hidden=physical||mobileUI.matches;body.dataset.complete='true';$bubble.hidden=true;updateControls();renderKey='';
}
function ingest(s,allowNew=true){
 if(!s||!Array.isArray(s.events)||!['idle','running','completed','error'].includes(s.state)||!Number.isInteger(s.revision))throw Error('Invalid state');
 if(s.runId!==currentRun){if(!allowNew)return;clearRun(s.runId)}
 if(backend&&s.revision<backend.revision)return;
 // Sequence, snapshot identity and final result are bound to the same run.
 if(s.events.some((e,i)=>e.seq!==i+1))throw Error('Invalid event sequence');
 backend=s;
 if(archiveMode&&s.archive){const source=$('#archive-status');if(source)source.textContent=s.archive.kind==='historical'?'历史 · '+s.archive.title+' · Binance Vision（不交易）':'虚构行情 · '+s.archive.title+'（不交易）';source.title='沿用原角色造型：同一助手三角色子代理离线模拟，非三家 API';;}
 if(firstPoll && s.runId && ['completed','error'].includes(s.state)){skipExisting=true;complete=true;text('#run-ref','上次会议已结束');}
 firstPoll=false;setConnected(true);updateBackendStatus();
 if(!s.runId){body.dataset.phase='idle';updateControls()}
}
async function poll(){
 if(pollBusy||requesting)return;pollBusy=true;const token=epoch;
 try{const r=await councilFetch('/api/council/status',{cache:'no-store',signal:AbortSignal.timeout(3000)});if(!r.ok)throw Error('HTTP '+r.status);const s=await r.json();if(token===epoch&&!requesting)ingest(s)}
 catch(e){if(token===epoch&&!requesting){setConnected(false);updateControls()}}
 finally{pollBusy=false}
}
async function start(){
 if(requesting||!connected||$start.disabled)return;
 const current=$scenario.value;epoch++;requesting=true;clearRun();body.dataset.complete='false';updateControls();
 text('#connection',recordedMode?'读取记录':'正在启动');
 try{
 const r=await councilFetch('/api/council/start',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({scenario:current}),signal:AbortSignal.timeout(6000)});
 if(!r.ok)throw Error('HTTP '+r.status);
 const s=await r.json();if(!s.runId)throw Error('未收到会议编号');clearRun(s.runId);
 }catch(e){toast(recordedMode?'没取到记录，再按一次试试。':'未能启动新会议，请确认本地后台。');setConnected(false)}
 finally{requesting=false;nextPoll=0;updateControls();void poll()}
}
function director(now){
 if(!bootReady||document.hidden||!connected||!backend||!backend.runId||skipExisting)return;
 if(shownSeq===0&&backend.events.length&&now-startTime<900)return;
 if((!manualReview||stepRequested)&&now>=eventUntil&&visualReady()&&shownSeq<backend.events.length){
  stepRequested=false;
  const e=backend.events[shownSeq];presented.push(e);shownSeq=e.seq;eventAt=now;eventUntil=now+(manualReview?1200:dur(e));updateStage(e);
 }
 if(now>=eventUntil&&visualReady()&&shownSeq===backend.events.length){
  if(backend.state==='completed'&&phase==='finished')revealReceipt();
  else if(backend.state==='error'){phase='error';body.dataset.phase='error';body.dataset.complete='false';clearReceipt();updateControls()}
 }
}
function sceneSnapshot(){
 if(!connected)return null;
 if(!backend||!currentRun||skipExisting)return null;
 const visible=presented.slice(),hasMarket=visible.some(e=>e.phase==='snapshot'),hasFinal=phase==='finished'&&backend.state==='completed'&&visible.some(e=>e.phase==='finished');
 return {...backend,events:visible,market:hasMarket?backend.market:null,result:hasFinal?backend.result:null};
}
const range={lifecycle:[12,15],idle:[0,2.8],snapshot:[0,3.3],A:[10.8,13.6],B:[13.6,17.5],C:[14,18.5],validation:[14,18],finished:[35.2,41.9],error:[0,2]};
function useFallback(reason){
 if(!S)return;
 mode='静帧';text('#scene-mode',mode);root.classList.remove('ready','physical-scenery');
 $('#read-text').hidden=true;$('#read-record').hidden=true;
 if(complete&&connected&&!mobileUI.matches)$receipt.hidden=false;
 body.dataset.renderMode=mode;body.classList.remove('scene-reset');S=null;propInfo=null;settledSeq=-1;
 if(reason)toast(reason);updateControls();
}
function draw(now){
 if(!S)return;
 if(S.r?.getContext?.().isContextLost?.()){useFallback('画面没跑起来，先看文字。');return;}
 sceneClock=advanceSceneClock(sceneClock,clockLastMs,now,perfFps??30);clockLastMs=now;

 const visible=connected?phase:'idle';
 const key=[currentRun,shownSeq,visible,complete,connected].join('|');
 const changed=key!==renderKey;
 if(changed){renderKey=key;stageClock=sceneClock;S.setCouncil?.(sceneSnapshot(),visible)}
 const ar=range[visible]||range.idle, k=visible==='idle'?Math.min(1,(now-startTime)/2800):Math.max(0,Math.min(1,(now-eventAt)/Math.max(1500,eventUntil-eventAt)));
 const target=ar[0]+(ar[1]-ar[0])*(motion?(visible==='finished'?.92:.5):k);
 t=target;
 const clk=sceneClock;
 const before=performance.now();
 S.draw(t,clk);sound.frame(clk,{runId:currentRun,shown:shownSeq,phase:visible,event:presented.at(-1),props:S.dbg?.props?.(),day:visible==='finished'?bounded((t-35.2)/2.2,0,1):0,complete});if(connected)body.classList.remove('scene-reset');const a=connected?S.getPropAnchors?.():null;propInfo=a?{...a,props:S.dbg?.props?.()||null,ambient:S.dbg?.ambient?.()||null}:null;
 // A frame only settles after the physical page for this exact event has
 // finished moving AND writing. A final record additionally needs receiptReady.
 // Retain the previous renderedSeq through a disconnect, but invalidate
 // settlement so that reconnection cannot skip the re-rendered current page.
 const currentPageReady=connected&&realPageReady(visible);
 if(!currentPageReady&&settledSeq===shownSeq)settledSeq=-1;
 // Never call an out-of-view or unfinished sheet rendered. If a device cannot
 // produce a usable view after many actual animation ticks, show the explicitly
 //-labelled text fallback instead of blocking the meeting or faking a pass.
 if(connected&&shownSeq>0&&!currentPageReady&&sceneClock-stageClock>16){useFallback('画面没跟上，先看文字。');return;}

 if(connected&&settledSeq!==shownSeq&&currentPageReady){
  if(eventFrames){try{S.r.getContext().finish()}catch{}}
  renderedSeq=shownSeq;renderedPhase=visible;settledSeq=shownSeq;
  if(!manualReview){const e=presented.at(-1);eventUntil=Math.max(eventUntil,performance.now()+(motion?80:lifecycleMode&&(phase==='finished'||e?.lifecycle)?(phase==='finished'?SCENES.finished:SCENES[e.lifecycle.status])?.hold??550:e?.phase==='validation'?(e.status==='REJECTED'?1000:Number(e.layer)===4?1100:200):pageNeedsVisible(e)?900:300));}
  updateControls();
 }
 frameSum+=performance.now()-before;frameN++;
 if(frameN>=25){const avg=frameSum/frameN;frameN=frameSum=0;if(!perfDpr&&avg>65&&sceneDpr>.6){sceneDpr=Math.max(.6,sceneDpr-.2);resize()}}
 if(!$bubble.hidden&&S.getActorAnchors){
  const a=S.getActorAnchors()?.[$bubble.dataset.role], mobile=innerWidth<741;
  const anchored=!!(a?.visible&&a.x>.02&&a.x<.98&&a.y>.04&&a.y<.96);$bubble.dataset.anchor=String(anchored);
  if(anchored){
    let x=a.x*innerWidth,y=a.y*innerHeight;
    const w=$bubble.offsetWidth,h=$bubble.offsetHeight;
    x=bounded(x,w/2+12,innerWidth-w/2-12);
    y=Math.min(innerHeight*(mobile?.70:.76),Math.max(innerHeight*(mobile?.39:.25)+h*.35,y));
    $bubble.style.left=x+'px';$bubble.style.top=y+'px';
  }
 }
}
function resize(){if(!S)return;const a=Math.round(innerWidth*sceneDpr),b=Math.round(innerHeight*sceneDpr);const k=a+'x'+b;if(k!==sizeKey){sizeKey=k;S.size(a,b);renderKey=''}}
let liveAt=0,liveRev=-1;
function nightWatch(t){
 watch.tick?.();
 watch.advance(visualReady()&&t>=eventUntil&&shownSeq?shownSeq:-1);watch.mark(complete);
 if(t-liveAt>450){liveAt=t;const l=watch.live();if(l&&l.rev!==liveRev&&S?.setLive){liveRev=l.rev;S.setLive(l);}if(!currentRun||complete){text('#watch',watch.watch());if(bootReady&&connected&&!requesting&&!$start.disabled&&watch.wake())void start();}else text('#watch','正在开会');}
}
function frame(now){
 requestAnimationFrame(frame);if(archiveAutoPending&&bootReady&&connected&&!requesting&&!$start.disabled){archiveAutoPending=false;void start()}if(nowMode)nightWatch(now);if(now>=nextPoll){nextPoll=now+420;void poll()}director(now);
 // Cap at 30fps and adapt resolution to actual renderer cost.
 const dirty=renderKey!==[currentRun,shownSeq,connected?phase:'idle',complete,connected].join('|');
 if(S&&(now-lastDraw>1000/(perfFps??30)||dirty)&&(!document.hidden||drawn===0)&&shouldRenderEventFrame({eventFrames,dirty,connected,settledSeq,shownSeq,visualTail:phase==='finished'&&!complete&&!motion})){lastDraw=now;drawn++;try{draw(now)}catch(e){useFallback('画面没跑起来，先看文字。')}}
}
if(manualReview){$('#review-next').hidden=false;$('#review-next').addEventListener('click',()=>{if(connected&&visualReady()&&!$('#review-next').disabled){stepRequested=true;eventUntil=0}});}
$start.addEventListener('click',start);
$('#read-text').addEventListener('click',()=>{const open=body.classList.toggle('text-expanded');$('#read-text').setAttribute('aria-expanded',String(open));$('#read-text').textContent=open?'收起文字':'读文字'});
$('#read-record').addEventListener('click',()=>{if(complete&&connected&&phase==='finished'&&backend?.result&&visualReady()){$receipt.hidden=false;closeMore();$('#close-receipt').focus();updateControls();}});
$('#again').addEventListener('click',()=>{$receipt.hidden=true;closing=true;updateControls();(mobileUI.matches?$start:$scenario).focus()});
$('#close-receipt').addEventListener('click',()=>{$receipt.hidden=true;closing=true;updateControls();$('#read-record').focus()});
$('#detail-toggle').addEventListener('click',()=>{$details.hidden=!$details.hidden;$('#detail-toggle').setAttribute('aria-expanded',String(!$details.hidden));if(mobileUI.matches&&!$details.hidden){closeMore();$('#close-detail').focus()}});
$('#close-detail').addEventListener('click',()=>{$details.hidden=true;$('#detail-toggle').setAttribute('aria-expanded','false');if(mobileUI.matches)$moreToggle.focus()});
$moreToggle.addEventListener('click',()=>{$more.hidden?openMore():closeMore(true)});
$('#more-close').addEventListener('click',()=>closeMore(true));
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!$more.hidden){e.preventDefault();closeMore(true)}});
mobileUI.addEventListener('change',layoutControls);layoutControls();
addEventListener('resize',resize);document.addEventListener('visibilitychange',()=>{clockLastMs=null;});
window.__council={get progress(){return{runId:currentRun,phase,revision:backend?.revision??0,shownSeq,backendState:backend?.state??'idle',connected,mode,complete,renderedSeq,renderedPhase,settledSeq,sceneEvidence:propInfo?{...propInfo,drawn}:null}},get sceneEvidence(){return propInfo?{...propInfo,drawn}:null},get renderedSeq(){return renderedSeq},get renderedPhase(){return renderedPhase},get runId(){return currentRun},get phase(){return phase},get revision(){return backend?.revision??0},get shownSeq(){return shownSeq},get backendState(){return backend?.state??'idle'},get connected(){return connected},get mode(){return mode},get complete(){return complete}};
async function boot(){
 clearRun();startTime=performance.now();updateControls();requestAnimationFrame(frame);
 try{
  await Promise.all(['400 20px UI','700 20px UI','900 20px UI','900 40px Serif'].map(f=>document.fonts.load(f,'凌晨三个市场')));
  if(new URLSearchParams(location.search).has('flat'))throw Error('static selected');
  S=await scene($('#c'),{aa:1,small:true,council:true,lowPower:!!perfDpr&&perfDpr<.7,reducedMotion:motion});
  resize();S.setCouncil?.(sceneSnapshot(),phase);S.draw(0,0);mode=eventFrames?'低负载':'实时';text('#scene-mode',mode);body.dataset.renderMode=mode;root.classList.add('ready');if(S.getPropAnchors){root.classList.add('physical-scenery');$('#read-text').hidden=false;}
 }catch(e){mode='静帧';text('#scene-mode',mode);body.dataset.renderMode=mode;S=null;root.classList.remove('ready','physical-scenery');$('#read-text').hidden=true;$('#read-record').hidden=true;body.classList.remove('scene-reset')}
 finally{bootReady=true;updateControls()}
}
if(nowMode){document.body.classList.add('now-mode');const w=document.createElement('p');w.id='watch';w.textContent='正在接行情';$('.control-row').before(w);$('.selector').hidden=true;
 if(watch.sim){const box=document.createElement('div');box.id='push';for(const [k,s,n] of [[1,'拉一把','↑'],[-1,'砸一下','↓']]){const b=document.createElement('button');b.type='button';b.className=k>0?'up':'down';b.innerHTML=s+' <span>'+n+'</span>';b.addEventListener('click',()=>{watch.push(k);sound.nudge(k);b.classList.remove('hit');void b.offsetWidth;b.classList.add('hit');});box.append(b);}document.body.append(box);}}
if(recordedMode){document.body.classList.add('recorded-mode');$scenario.value='reject';}
if(lifecycleMode){
 body.classList.add('lifecycle-mode');$('#intro').hidden=true;
 const options={night:'这一夜',roundtrip:'完整生命周期',large_gain:'较大平仓盈利',modest_loss:'小额平仓亏损',large_loss:'较大平仓亏损',flat_close:'平仓持平',cancel:'委托取消'};
 $scenario.replaceChildren(...Object.entries(options).map(([value,label])=>new Option(label,value)));$scenario.value=lifecycleScenario;
 $('.selector label').textContent='持仓记录';$('.control-head .kicker').textContent='持仓记录';
 text('#detail-toggle','事件底稿 ↗');text('#read-record','读记录 ↗');text('#again','再看一份 ↗');
 const w=$('#lifecycle-source');w.hidden=false;
 const steps=$('.steps');steps.replaceChildren(...[['snapshot','01','来源'],['lifecycle','02','持仓变化'],['finished','03','结算记录']].map(([phase,no,label])=>{const li=document.createElement('li');li.dataset.phase=phase;const b=document.createElement('b');b.textContent=no;li.append(b,document.createTextNode(label));return li;}));
}
if(archiveMode){document.body.classList.add('archive-mode');const w=document.createElement('p');w.id='archive-status';w.textContent='档案 #'+(archiveId??'')+' · 离线复演（不交易）';$('.control-row').before(w);$('.selector').hidden=true;$('#intro').hidden=true;}
text('#live-call',idleNotice);
boot();
