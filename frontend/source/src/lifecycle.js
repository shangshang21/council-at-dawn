// Presentation only: consumes already recorded observations. No execution API,
// order decisions, risk policy, exchange credentials or recommendations here.
// Amounts are synthetic USDT or supplied read-only net P&L, never inferred from price alone.
export const LIFECYCLE_MODE='POSITION_LIFECYCLE';
export const LIFECYCLE_MOODS=Object.freeze({
 filled_partial:['attentive','skeptical','thoughtful'], partial_unknown:['thoughtful','tense','skeptical'], realized_unknown:['thoughtful','skeptical','thoughtful'], cancel_remaining:['thoughtful','attentive','calm'], pending:['attentive','skeptical','thoughtful'], filled:['eager','attentive','satisfied'],
 floating_gain:['satisfied','attentive','calm'], floating_big_gain:['eager','skeptical','thoughtful'],
 floating_loss:['uneasy','tense','thoughtful'], floating_big_loss:['startled','tense','skeptical'],
 flat:['attentive','thoughtful','calm'], recovered:['thoughtful','attentive','thoughtful'],
 stale:['thoughtful','tense','skeptical'], close_pending:['attentive','skeptical','thoughtful'],
 partial_gain:['satisfied','thoughtful','attentive'], partial_loss:['disappointed','tense','thoughtful'],
 partial_flat:['attentive','thoughtful','calm'], realized_gain:['satisfied','relieved','satisfied'],
 realized_big_gain:['eager','satisfied','relieved'], realized_loss:['disappointed','thoughtful','calm'],
 realized_big_loss:['disappointed','tense','thoughtful'], realized_flat:['calm','attentive','thoughtful'],
 canceled:['thoughtful','relieved','calm'], idle:['attentive','calm','thoughtful']
});
const LABELS={filled_partial:'开仓部分成交',partial_unknown:'部分平仓 · 已实现待确认',realized_unknown:'全部平仓 · 已实现待确认',cancel_remaining:'剩余开仓委托取消',pending:'委托待成交',filled:'开仓成交确认',floating_gain:'持仓浮盈',floating_big_gain:'持仓较大浮盈',
 floating_loss:'持仓浮亏',floating_big_loss:'持仓较大浮亏',flat:'持仓盈亏持平',recovered:'持仓数据恢复',
 stale:'浮动盈亏待确认',close_pending:'平仓委托待成交',partial_gain:'部分平仓 · 累计已实现盈利',partial_loss:'部分平仓 · 累计已实现亏损',
 partial_flat:'部分平仓 · 已实现持平',realized_gain:'全部平仓 · 已实现盈利',realized_big_gain:'全部平仓 · 较大已实现盈利',
 realized_loss:'全部平仓 · 已实现亏损',realized_big_loss:'全部平仓 · 较大已实现亏损',realized_flat:'全部平仓 · 已实现持平',canceled:'未成交委托取消',idle:'等待记录'};
const NOTES={filled_partial:'仅部分成交，剩余委托仍待确认。',partial_unknown:'部分平仓已确认，缺少结算净额，不猜测盈亏。',realized_unknown:'全部平仓已确认，但缺少累计结算净额。',cancel_remaining:'仅取消未成交数量，已有持仓保留。',pending:'委托不等于成交，未创建持仓。',filled:'收到了开仓成交事件，浮动盈亏还未确认。',
 floating_gain:'尚未平仓，盈利可能变化。',floating_big_gain:'浮盈扩大，仍未落袋。',floating_loss:'还在持仓，亏损尚未结算。',
 floating_big_loss:'浮亏扩大，不把未结算亏损当成已实现亏损。',flat:'浮动盈亏归零，不代表已经平仓。',
 recovered:'报价恢复；新的有效读数重新可用。',stale:'报价过期、缺失或非法；不显示过期浮动盈亏。',
 close_pending:'平仓委托还未成交，不算已实现盈亏。',partial_gain:'仅部分已结算；剩余持仓浮动盈亏单列。',
 partial_loss:'仅部分已结算；剩余持仓浮动盈亏单列。',partial_flat:'部分平仓，剩余持仓未结算。',
 realized_gain:'全部平仓，显示已实现净盈亏。',realized_big_gain:'全部平仓，显示已实现净盈亏。',
 realized_loss:'全部平仓，复盘已实现净亏损。',realized_big_loss:'全部平仓，记录已实现净亏损，保持复盘姿态。',
 realized_flat:'全部平仓，净盈亏持平。',canceled:'委托取消，无成交，无持仓。',idle:'暂无持仓事件。'};
const ROLES=['A','B','C'], FACE={attentive:7,calm:7,skeptical:8,tense:9,uneasy:9,eager:10,relieved:11,disappointed:12,surprised:13,satisfied:14,thoughtful:15,blinking:16,apologetic:17,startled:18,speaking:19};
const finite=v=>typeof v==='number'&&Number.isFinite(v);
const id=v=>typeof v==='string'&&/^[A-Za-z0-9_-]{1,64}$/.test(v);
const cents=v=>finite(v)&&Math.abs(v)<=1e8&&Math.abs(Math.round(v*100)-v*100)<.000001;
const amount=v=>Math.round(v*100)/100;
const natural=v=>Number.isSafeInteger(v)&&v>=0;
const positive=v=>natural(v)&&v>0;
const STALE_MS=30000, BIG_PNL=5; // fixture display intensity, NOT a risk/order threshold
const classify=(v,prefix)=>v===0?(prefix==='floating'?'flat':prefix+'_flat'):prefix+(Math.abs(v)>=BIG_PNL?'_big':'')+(v>0?'_gain':'_loss');
const initial=source=>({source,status:'idle',positionId:null,orderId:null,qty:0,unrealized:null,realized:null,lastQuoteAt:null,lastSeq:0,lastEventId:null,closed:false,openPending:false,closePending:false,pendingQty:0,realizedKnown:true,complete:false});
const decorate=s=>{const valuation=s.unrealized==null?null:classify(s.unrealized,'floating');const mood=s.status==='recovered'&&s.unrealized<0?valuation:s.status;return {...s,valuation,label:LABELS[s.status],note:NOTES[s.status],moods:Object.fromEntries(ROLES.map((r,i)=>[r,LIFECYCLE_MOODS[mood][i]]))};};
export const lifecycleSummary=s=>({label:s.label, note:s.note, sourceLabel:s.source==='fixture'?'合成持仓演出 · 不交易':'只读事件 · 不交易',
 unrealized:s.qty>0&&s.unrealized!=null?s.unrealized:null,realized:s.realized??null,qty:s.qty,pendingQty:s.pendingQty,openPending:s.openPending,closePending:s.closePending,positionId:s.positionId??'—',orderId:s.orderId??'—',moods:s.moods,status:s.status});
function fresh(e,nowMs){return natural(e.quoteAt)&&e.quoteAt<=e.at&&e.quoteAt<=nowMs&&e.at-e.quoteAt<=STALE_MS&&nowMs-e.quoteAt<=STALE_MS&&cents(e.unrealized)}
// Sequence numbers are per position stream. New positions require a fresh projector.
// Ignored duplicates/out-of-order/foreign identities DO NOT replay animation or replace current evidence.
export function projectLifecycle(events,{source='fixture',nowMs=null}={}){
 if(!['fixture','verified-readonly'].includes(source))throw Error('invalid source');
 let s=initial(source);const seen=new Set(),history=[],ignored=[];
 for(const e of events??[]){
  if(!e||!id(e.eventId)||!positive(e.seq)||!natural(e.at)||!id(e.positionId)||!id(e.orderId)||e.source!==source){ignored.push({eventId:e?.eventId??null,reason:'invalid-envelope'});continue;}
  if(seen.has(e.eventId)||e.seq<=s.lastSeq||e.at<(s.lastAt??0)||s.positionId&&e.positionId!==s.positionId){ignored.push({eventId:e.eventId,reason:'duplicate-order-identity'});continue;}
  if(source==='verified-readonly'&&!e.receiptVerified&&['OPEN_FILL','CLOSE_FILL'].includes(e.type)){ignored.push({eventId:e.eventId,reason:'unverified-fill'});continue;}
  const now=nowMs??e.at;if(!natural(now)||e.at>now){ignored.push({eventId:e.eventId,reason:'future-event'});continue;}
  const p={...s};
  let ok=true;
  switch(e.type){
   case 'OPEN_ORDER':
    if(s.positionId||s.closed||!positive(e.qty))ok=false;
    else Object.assign(p,{positionId:e.positionId,orderId:e.orderId,openPending:true,pendingQty:e.qty,status:'pending'});break;
   case 'OPEN_FILL':
    if(!s.openPending||e.orderId!==s.orderId||!positive(e.qty)||e.qty>s.pendingQty)ok=false;
    else {p.pendingQty=s.pendingQty-e.qty;Object.assign(p,{qty:s.qty+e.qty,openPending:p.pendingQty>0,realized:null,unrealized:null,lastQuoteAt:null,status:p.pendingQty?'filled_partial':'filled'});}break;
   case 'MARK':
    if(s.qty<=0||s.closed||s.orderId!==e.orderId)ok=false;
    else if(!fresh(e,e.at)){Object.assign(p,{unrealized:null,lastQuoteAt:null,status:'stale'});}
    else {
     p.unrealized=amount(e.unrealized);p.lastQuoteAt=e.quoteAt;
     p.status=s.status==='stale'?'recovered':classify(p.unrealized,'floating');
    }break;
   case 'DATA_GAP':
    if(s.qty<=0||s.closed||e.orderId!==s.orderId)ok=false;
    else Object.assign(p,{unrealized:null,lastQuoteAt:null,status:'stale'});break;
   case 'CLOSE_ORDER':
    if(s.qty<=0||s.closed||s.closePending||s.openPending||e.orderId===s.orderId||!positive(e.qty)||e.qty>s.qty)ok=false;
    else Object.assign(p,{orderId:e.orderId,closePending:true,pendingQty:e.qty,status:'close_pending'});break;
   case 'CLOSE_FILL':
    if(!s.closePending||!positive(e.qty)||e.qty>s.qty||e.qty>s.pendingQty||e.orderId!==s.orderId)ok=false;
    else {
     p.qty=s.qty-e.qty;p.realizedKnown=s.realizedKnown&&cents(e.realizedDelta);p.realized=p.realizedKnown?amount((s.realized??0)+e.realizedDelta):null;p.pendingQty=s.pendingQty-e.qty;p.closePending=p.pendingQty>0;
     if(p.qty===0)Object.assign(p,{status:p.realizedKnown?classify(p.realized,'realized'):'realized_unknown',unrealized:null,lastQuoteAt:null,closed:true,complete:true});
     else Object.assign(p,{status:!p.realizedKnown?'partial_unknown':p.realized>0?'partial_gain':p.realized<0?'partial_loss':'partial_flat',unrealized:fresh(e,e.at)?amount(e.unrealized):null,lastQuoteAt:fresh(e,e.at)?e.quoteAt:null});
    }break;
   case 'CANCEL_OPEN':
    if(!s.openPending||e.orderId!==s.orderId)ok=false;
    else Object.assign(p,{status:s.qty?'cancel_remaining':'canceled',pendingQty:0,openPending:false,closed:!s.qty,complete:!s.qty});break;
   default:ok=false;
  }
  if(!ok){ignored.push({eventId:e.eventId,reason:'invalid-transition'});continue;}
  if(p.qty>0&&p.lastQuoteAt!=null&&e.at-p.lastQuoteAt>STALE_MS)Object.assign(p,{unrealized:null,lastQuoteAt:null,status:'stale'});
  seen.add(e.eventId);s={...p,lastSeq:e.seq,lastEventId:e.eventId,lastAt:e.at,lastType:e.type};
  history.push({event:e,state:decorate(s)});
 }
 // Live read-only view may become stale WITHOUT a new mark: never freeze a positive expression.
 if(nowMs!=null&&s.qty>0&&s.lastQuoteAt!=null&&nowMs-s.lastQuoteAt>STALE_MS)s={...s,unrealized:null,lastQuoteAt:null,status:'stale'};
 return {state:decorate(s),history,ignored};
}
export function lifecycleActing(view,role,clock,{talking=false,onMove=false,reducedMotion=false}={}){
 if(view?.mode!==LIFECYCLE_MODE)return null;
 const mood=view.latest?.lifecycle?.moods?.[role]??'attentive',base=FACE[mood]??7;
 if(onMove||reducedMotion)return {face:base,yaw:0,nod:0,roll:0,bob:0,mood};
 const i=ROLES.indexOf(role),wave=Math.sin(clock*(mood==='tense'||mood==='startled'?6:2.7)+i*.75);
 const lift=['eager','satisfied','relieved'].includes(mood),subdued=['disappointed','thoughtful','skeptical'].includes(mood);
 const blink=(clock+i*.43)%4.8<.07&&base!==18;
 return {face:blink?16:base,mood,yaw:0,nod:subdued?.025+.018*wave:lift?-.025+.01*wave:.012*wave,
 roll:subdued?-.017+.007*wave:lift?.016*wave:.014*wave,
 bob:role==='A'&&mood==='eager'?.026*Math.max(0,wave):0};
}
