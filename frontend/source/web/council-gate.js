// The scene owns page motion; the director may not substitute a timeout for it.
export function pageNeedsVisible(event){
  return /_(result|error)$/.test(event?.phase||'')||['validation','finished'].includes(event?.phase);
}
export function pageIsSettled({seq, phase, info, hasAnchors=true, requireVisible=false,requireInk=false}){
  if(!hasAnchors)return true;
  if(seq===0)return !!info?.pageReady && info.paper?.seq==null && !info.turning && !info.writing;
  const p=info?.props;
  const inkSettled=!requireInk||(
    Number.isInteger(info?.inkCount)&&Number.isInteger(info?.inkTotal)&&info.inkTotal>0
    && info.inkCount===info.inkTotal&&info.inkProgress===1&&p?.contentSeq===seq
    && info.penContact===false&&info.pickingUp===false&&info.penResting===true
    && (p.penGrip==null||info.penHeld===true)
  );
  return inkSettled&&!!info?.pageReady && info.paper?.seq===seq && !info.turning && !info.writing
    && (!requireVisible||info.paper.visible===true)
    && (phase!=='finished'||!!info.receiptReady);
}
export function shouldRenderEventFrame({eventFrames,dirty,connected,settledSeq,shownSeq,visualTail=false}){
  return !eventFrames||dirty||(connected&&(settledSeq!==shownSeq||visualTail));
}

// Don't let pauses, browser throttling or a long GPU frame skip the entire
// causal movement. Otherwise the real draw clock follows elapsed time.
export function advanceSceneClock(clock,lastMs,nowMs,fps=30){
  if(lastMs===null||!Number.isFinite(lastMs))return clock;
  const ceiling=Math.max(.15,1.25/Math.max(1,fps));
  return clock+Math.max(0,Math.min(ceiling,(nowMs-lastMs)/1000));
}
