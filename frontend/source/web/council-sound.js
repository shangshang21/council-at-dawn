// The room makes the sounds, not the interface: every cue below is something visible happening on the desk.
// One engine drives both the page (live clock) and the film (offline render from the same frame states).
import INDEX from './council-foley.json';
import {landings,PEEL} from '../src/film.js';
const cl=(x,a=0,b=1)=>Math.max(a,Math.min(b,x));
const pick=(n,last)=>{let k;do k=1+Math.floor(Math.random()*n);while(n>1&&k===last.v);last.v=k;return k;};
export function createFoley(ctx,buffer,dest){
 const out=ctx.createGain(),comp=ctx.createDynamicsCompressor();comp.threshold.value=-14;comp.ratio.value=3;comp.attack.value=.003;comp.release.value=.18;out.gain.value=2.8;out.connect(comp);comp.connect(dest);
 const bed=ctx.createGain();bed.gain.value=0;bed.connect(out);
 const last={flip:{},tick:{},key:{},pat:{}};
 let prev=null,pen=null,birds=[],roomOn=false,penPos=0;
 function play(name,at,vol=1,{rate=1,pan=0,offset=0,length=null,to=out}={}){
  const seg=INDEX[name];if(!seg)return null;const s=ctx.createBufferSource(),g=ctx.createGain();s.buffer=buffer;s.playbackRate.value=rate;g.gain.value=vol;s.connect(g);
  if(pan&&ctx.createStereoPanner){const p=ctx.createStereoPanner();p.pan.value=pan;g.connect(p);p.connect(to);}else g.connect(to);
  s.start(Math.max(0,at),seg[0]+offset,length??(seg[1]-offset));return {s,g};
 }
 function room(at){if(roomOn)return;roomOn=true;const seg=INDEX.room,s=ctx.createBufferSource();s.buffer=buffer;s.loop=true;s.loopStart=seg[0]+.1;s.loopEnd=seg[0]+seg[1]-.1;s.connect(bed);s.start(Math.max(0,at),seg[0]+.1);bed.gain.setValueAtTime(0,at);bed.gain.linearRampToValueAtTime(.075,at+1.6);}
 // 没信号的沙沙声：一段很轻的噪声，只在雪花还在的时候响。
 let hissing=null;
 function hiss(at,level){if(!hissing&&!level)return;if(!hissing){const n=ctx.sampleRate*2,b=ctx.createBuffer(1,n,ctx.sampleRate),d=b.getChannelData(0);for(let i=0;i<n;i++)d[i]=Math.random()*2-1;const s=ctx.createBufferSource(),f=ctx.createBiquadFilter(),g=ctx.createGain();s.buffer=b;s.loop=true;f.type='bandpass';f.frequency.value=2600;f.Q.value=.5;g.gain.value=0;s.connect(f);f.connect(g);g.connect(out);s.start(at);hissing={s,g};}hissing.g.gain.setTargetAtTime(level,at,level?.12:.28);if(!level){hissing.s.stop(at+1.8);hissing=null;}}
 // The writing sound is gated by real nib contact, so it stops between characters' lines when the pen lifts.
 function penDown(at,level){if(pen)return;const len=INDEX.write[1];const g=play('write',at,0,{rate:.96+Math.random()*.08,pan:-.18,offset:penPos%(len-4),length:4});penPos+=1.7;pen=g;g.g.gain.setValueAtTime(0,at);g.g.gain.linearRampToValueAtTime(level,at+.03);}
 function penUp(at){if(!pen)return;const p=pen;pen=null;p.g.gain.cancelScheduledValues(at);p.g.gain.setTargetAtTime(0,at,.022);try{p.s.stop(at+.2);}catch{}}
 // Peel off the laptop, run across the keys, jump to the phone: 2.6 s, timed from the film's own landings.
 function entrance(at){
  const k=t=>at+(t-5.1)/7.3*2.6;
  PEEL.forEach((p,i)=>play('peel'+(i+1),k(p[0])+.02,.62,{pan:[-.35,0,.3][i],rate:[.94,1,1.1][i]}));
  let n=-1;for(const l of [...landings].sort((a,b)=>a.t-b.t)){if(l.t<5.1||l.t>10.6||l.drag)continue;const t=k(l.t);if(t-n<.045)continue;n=t;const pan=[-.35,0,.3][l.who]??0;if(l.key)play('key'+pick(8,last.key),t,.40+.12*Math.random(),{pan,rate:[.92,1,1.12][l.who]});else play('pat'+pick(3,last.pat),t,.34,{pan,rate:[.85,1,1.15][l.who]});}
  [[2.18,.3,.8],[2.52,.18,1],[2.62,.42,1.18]].forEach(([d,p,r])=>play('pat'+pick(3,last.pat),at+d,.62,{pan:p,rate:r}));
 }
 function frame(at,st){
  const q=prev,p=st.props;prev={...st,props:p&&{...p}};
  if(!q||q.runId!==st.runId||st.phase==='idle'){penUp(at);birds=[];room(at);if(!q||q.runId!==st.runId)bed.gain.setTargetAtTime(.075,at,.4);if(st.phase==='idle')return;}
  const e=st.event,fresh=!q||q.runId!==st.runId||q.shown!==st.shown;
  if(fresh&&e){
   if(e.phase==='snapshot')[.12,.27,.36,.58].forEach((d,i)=>play('key'+pick(8,last.key),at+d,i===3?.62:.42,{pan:.35}));
   if(e.phase==='A_start')entrance(at);
   if(e.phase==='B_start')play('buzz',at+.05,.42,{pan:.4});
   if(e.phase==='A_result'||e.phase==='B_result'||e.phase==='B_error')play('buzz',at,.34,{pan:.4,rate:e.role==='B'?1.06:.97});
   if(e.phase==='C_start')play('pat'+pick(3,last.pat),at+.05,.4);
   if(e.phase==='finished')bed.gain.setTargetAtTime(.045,at,.8);
  }
  if(p){
   const o=q?.props;
   if(p.turning&&!o?.turning)play('flip'+pick(6,last.flip),at,.72,{pan:-.12,rate:.94+Math.random()*.12});
   const mark=p.penContact&&p.mark;
   if(mark){
    if(!o?.penContact||o.markLine!==p.markLine){penUp(at);
     if(mark==='tick')play('tick'+(((p.layer||1)-1)%4+1),at,.85,{rate:1.02+.05*(p.layer||1),pan:.05});
     else play(p.markLine%2?'slash2':'slash1',at,.95,{pan:.05});}
   }else if(p.penContact)penDown(at,.72);else penUp(at);
   // Before the third gate is marked the room holds its breath; the thump is the second stroke landing.
   if(p.holding&&!o?.holding){bed.gain.cancelScheduledValues(at);bed.gain.setTargetAtTime(.006,at,.09);}
   if(p.impact!=null&&o?.impact==null){play('thump',at,.28,{rate:.82});play('put',at+.06,.3,{rate:.8});bed.gain.setTargetAtTime(.075,at+.9,.5);}
   if(o&&!p.penContact&&p.putting&&!o.putting)play('put',at+.42,.42,{pan:-.1});
  }
  // 持仓演出：跳、挡、断线、合电脑。都跟着画面里真发生的动作走。
  const g=p?.stage,o0=q?.props?.stage,past=t=>g&&g.age>=t&&(o0?.kind!==g.kind||o0.age<t);
  if(g?.kind!=='lost'&&g?.kind!=='snow')hiss(at,0);else hiss(at,g.kind==='snow'&&g.age>1.3?.0055:.0125);
  if(g?.kind==='lost'&&o0?.kind!=='lost')play('buzz',at,.26,{rate:.7,pan:.3});
  if(g?.kind==='joy')for(const t of [.52,1.0,1.49,1.98])if(past(t))play('pat'+pick(3,last.pat),at,.5,{rate:.85,pan:.1});
  if(g?.kind==='guard'){if(past(.15)){bed.gain.cancelScheduledValues(at);bed.gain.setTargetAtTime(.03,at,.35);}if(past(.5))play('pat'+pick(3,last.pat),at,.45,{rate:.8,pan:.35});if(past(.76)){play('put',at,.55,{rate:.75,pan:-.1});play('thump',at,.16,{rate:.75});}}
  else if(o0?.kind==='guard')bed.gain.setTargetAtTime(.075,at,.5);
  if(g?.kind==='close'){if(past(1.28)){play('put',at,1,{rate:.7});play('thump',at,.34,{rate:.95});}if(past(1.05))play('flip4',at,.35,{rate:1.15});if(past(2.35))play('pat1',at,.22,{rate:1.3});}
  if(st.day>.12){const due=[[0,'bird2',.20,.55],[1.5,'bird1',.30,-.5],[3.3,'bird4',.34,.35],[6.4,'bird3',.26,-.6],[9.2,'bird5',.24,.5]];if(!birds.length)birds=due.map(([d,n,v,pan])=>({at:at+d,n,v,pan,done:false}));for(const b of birds)if(!b.done&&at>=b.at-.05){b.done=true;play(b.n,Math.max(at,b.at),b.v,{pan:b.pan});}}
 }
 return {frame,nudge(k,t=ctx.currentTime+.01){play('buzz',t,.45,{pan:.4,rate:k>0?1.12:.86});play('put',t,.5,{rate:k>0?1.15:.8});},stop(){penUp(ctx.currentTime);}};
}
export function createSound(button){
 let ctx=null,foley=null,on=false,buffer=null;const trace=window.__trace;let seen=0;
 const label=s=>{if(button)button.textContent='声音 · '+s;};
 async function set(v){
  if(v&&!ctx){label('取');try{ctx=new (window.AudioContext||window.webkitAudioContext)();void ctx.resume();const raw=await (await fetch('sound/foley.m4a')).arrayBuffer();buffer=await new Promise((r,j)=>ctx.decodeAudioData(raw,r,j));foley=createFoley(ctx,buffer,ctx.destination);}catch{ctx=null;label('没取到');button?.setAttribute('aria-pressed','false');return;}}
  on=v;button?.setAttribute('aria-pressed',String(v));label(v?'开':'关');if(ctx)await(v?ctx.resume():ctx.suspend());
 }
 button?.addEventListener('click',()=>void set(!on));
 document.addEventListener('visibilitychange',()=>{if(ctx&&on)void(document.hidden?ctx.suspend():ctx.resume());});
 return {nudge(k){if(trace)trace.push([seen,{nudge:k}]);if(on&&foley)foley.nudge(k);},frame(clk,st){seen=clk;if(trace)trace.push([clk,JSON.parse(JSON.stringify(st))]);if(on&&foley&&ctx.state==='running')foley.frame(ctx.currentTime+.012,st);},set,get on(){return on;}};
}
// Used by the film renderer: same cues, rendered faster than real time.
export async function renderFoley(trace,seconds,t0=0){
 const C=new OfflineAudioContext(2,Math.ceil(seconds*48000),48000);const b=await C.decodeAudioData(await(await fetch('sound/foley.m4a')).arrayBuffer());
 const f=createFoley(C,b,C.destination);
 for(const [t,st] of trace)st.nudge?f.nudge(st.nudge,t-t0):f.frame(t-t0,st);
 return C.startRendering();
}
