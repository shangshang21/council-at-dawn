// 原始摊开笔记本：固定书脊，翻动旧页，原笔记入实际事件。
// 只呈现导演已经交付的事件与结果，不模拟、不推算真实账户/订单。
import {LIFECYCLE_MODE,lifecycleSummary} from './lifecycle.js';
import { visibleCouncil } from './council-textures.js';
import { planInk, inkAt, alongPath } from './council-ink.js';
import { say, GATES, VERDICT, WHY } from './council-words.js';
const UI='UI,"PingFang SC","Noto Sans SC",sans-serif';
const SERIF='Serif,"Songti SC",serif';
const MONO='"SF Mono",Menlo,Consolas,monospace';
const ink='#302334', minor='#776659', terracotta='#9d483b', kraft='#e6d5ad', paper='#f3e5c6';
const roleNames={ A:'市场分析员',B:'风险审查员',C:'最终裁决员' };
const COLORS={A:'#38658a',B:'#71618d',C:'#a76436'};
const phases={idle:'准备开会',snapshot:'看看行情',A:'能不能买',B:'亏得起吗',C:'那到底买不买',validation:'过四道关',finished:'会议记录',error:'先停一停'};
const clean=v=>v===null||v===undefined||v===''?'—':String(v).replace(/[\u0000-\u001f\u007f]/g,' ').slice(0,290);
const percent=v=>v==null||v===''||!Number.isFinite(Number(v))?'—':(Number(v)>=0?'+':'')+Number(v).toFixed(2)+'%';
const cl=(x,a=0,b=1)=>Math.max(a,Math.min(b,x)), smooth=x=>{x=cl(x);return x*x*(3-2*x);};
function label(g,v,x,y,size=48,color=ink,weight=600,align='left',family=UI){g.textBaseline='alphabetic';g.textAlign=align;g.font=`${weight} ${size}px ${family}`;g.fillStyle=color;g.fillText(clean(v),x,y);}
function rule(g,x,y,w,col='#b1a07d',h=3){g.fillStyle=col;g.fillRect(x,y,w,h);}
function wrapped(g,text,x,y,w,size=48,limit=5,color=ink,draw=null){
  g.font=`600 ${size}px ${UI}`;g.textBaseline='alphabetic';g.textAlign='left';g.fillStyle=color;
  let lines=[],buf='';for(const ch of [...clean(text)]){if(buf&&g.measureText(buf+ch).width>w){lines.push(buf);buf=ch;}else buf+=ch;}if(buf)lines.push(buf);
  if(lines.length>limit){lines=lines.slice(0,limit);let end=lines[limit-1];while(end&&g.measureText(end+'…').width>w)end=end.slice(0,-1);lines[limit-1]=end+'…';}
  lines.forEach((line,i)=>draw?draw(line,x,y+i*size*1.27,size,color,600):g.fillText(line,x,y+i*size*1.27));return y+lines.length*size*1.27;
}
function pill(g,s,x,y,col=ink){g.font=`800 40px ${UI}`;const w=Math.min(450,g.measureText(clean(s)).width+44);g.fillStyle=col;g.fillRect(x,y,w,62);label(g,s,x+22,y+46,40,'#fff3d7',800);}
function actualResult(v){
 const r=v.result;if(v.mode===LIFECYCLE_MODE)return v.phase==='finished'&&!!r?.lifecycle&&r.executionCalled===false&&r.orders===0&&r.fills===0&&!!v.latest?.lifecycle?.complete;
 const count=n=>n!==null&&n!==undefined&&n!==''&&Number.isInteger(Number(n))&&Number(n)>=0;
 return v.phase==='finished'&&v.latest?.phase==='finished'&&!!r&&!!r.outcome&&!!r.decision&&count(r.orders)&&count(r.fills)&&(r.archive===true||(r.balance!==null&&r.balance!==undefined&&r.balance!==''&&Number.isFinite(Number(r.balance))))&&r.executionCalled===false&&r.virtualOrderCreated===false;
}
function genuineLayers(v){
 const list=actualResult(v)&&Array.isArray(v.result.validation)?v.result.validation:v.events.filter(e=>e.phase==='validation');
 return [1,2,3,4].map(i=>list.filter(l=>Number(l.layer)===i).at(-1)??null);
}
// Ticks and crosses are drawn by the pen, stroke by stroke. Same geometry when printed on the record page.
const TICK=(x,y,k)=>[[x-46*k,y-34*k],[x-12*k,y+4*k],[x+62*k,y-84*k]];
const CROSS=(x,y,k)=>[[[x-52*k,y-88*k],[x+50*k,y+10*k]],[[x+54*k,y-90*k],[x-50*k,y+14*k]]];
function stroke(g,path,f,color,w){
 const [x,y,i]=alongPath(path,f);g.save();g.strokeStyle=color;g.lineWidth=w;g.lineCap=g.lineJoin='round';g.beginPath();g.moveTo(...path[0]);for(let k=1;k<=i;k++)g.lineTo(...path[k]);g.lineTo(x,y);g.stroke();g.restore();
}
const GREEN='#4f6b4a';
function renderPaper(g,v,runs=[],part=0){
 const write=(v,x,y,size=48,color=ink,weight=600,align='left',family=UI,extra={})=>{const text=clean(v),font=weight+' '+size+'px '+family;g.font=font;const chars=Array.from(text),width=g.measureText(text).width,left=align==='right'?x-width:align==='center'?x-width/2:x;const edges=chars.map((_,i)=>g.measureText(chars.slice(0,i+1).join('')).width);runs.push({text,chars,edges,x:left,y,size,font,color,width,...extra});};
 const mark=(path,color,w,seconds,wait=0)=>{let L=0;for(let i=1;i<path.length;i++)L+=Math.hypot(path[i][0]-path[i-1][0],path[i][1]-path[i-1][1]);runs.push({text:'/',chars:['/'],edges:[L],path,color,w,width:L,seconds,wait});};
 const W=g.canvas.width,H=g.canvas.height;
 const grad=g.createLinearGradient(0,0,W,H);grad.addColorStop(0,'#fff3d7');grad.addColorStop(.63,paper);grad.addColorStop(1,'#e9d3ac');g.fillStyle=grad;g.fillRect(0,0,W,H);
 g.fillStyle='rgba(94,67,55,.065)';for(let y=12;y<H;y+=12)for(let x=12+(y%24?6:0);x<W;x+=12){if((x*7+y*13)%17<4)g.fillRect(x,y,1.5,1.5);}
 g.strokeStyle='rgba(133,106,79,.22)';g.lineWidth=2;for(let y=111;y<H-35;y+=72){g.beginPath();g.moveTo(35,y);g.lineTo(W-30,y);g.stroke();} g.strokeStyle='#bf7a69';g.beginPath();g.moveTo(37,26);g.lineTo(37,H-26);g.stroke();
 const isReceipt=actualResult(v), latest=v.latest, phase=v.phase, r=v.result;
 const page={A:1,B:2,C:3,validation:4,finished:5}[phase];
 rule(g,62,105,W-124,ink,6);label(g,'凌晨决议',62,80,36,terracotta,900,'left',SERIF);label(g,page?'第 '+page+' 页':'',W-62,80,32,minor,700,'right');
 if(v.mode===LIFECYCLE_MODE&&v.position){
   const m=lifecycleSummary(v.position),signed=n=>n==null?'—':(n>0?'+':'')+n.toFixed(2);
   label(g,'合成记录 · 不交易',62,210,38,minor,700);
   wrapped(g,m.label,62,328,W-124,66,2,ink,write);
   rule(g,62,440,W-124,ink,4);
   label(g,'浮动净盈亏 USDT',62,532,42,minor,700);write(signed(m.unrealized),W-62,645,94,m.unrealized>0?GREEN:m.unrealized<0?terracotta:ink,900,'right',MONO);
   rule(g,62,710,W-124,ink,4);
   label(g,'累计已实现 USDT',62,792,42,minor,700);write(signed(m.realized),W-62,898,94,m.realized>0?GREEN:m.realized<0?terracotta:ink,900,'right',MONO);
   label(g,'剩余数量 '+m.qty+(m.pendingQty?' · 待成交 '+m.pendingQty:''),62,1006,48,ink,700);
   return;
 }
 if(isReceipt){
   // The last page: one big answer, the three numbers that did not move, the four marks again.
   write(VERDICT[r.outcome]??clean(r.outcome),62,330,190,r.outcome==='ACCEPTED'?GREEN:terracotta,900,'left',SERIF,{seconds:.9});
   rule(g,62,408,W-124,ink,6);
   [['下单',r.orders,62],['成交',r.fills,330]].forEach(([k,n,x])=>{label(g,k,x,478,40,minor,800);write(n,x,592,104,ink,900,'left',MONO);});
   label(g,r.archive?'未使用资金':'余额 USDT',W-62,478,40,minor,800,'right');write(r.balance,W-62,592,104,ink,900,'right',MONO);
   rule(g,62,648,W-124,ink,4);
   const rows=genuineLayers(v),any=rows.some(Boolean);
   if(any)rows.forEach((e,i)=>{const x=150+i*220,y=800;if(!e){label(g,r.archive&&r.outcome==='STOPPED'&&i===3?'中止':'—',x,y,58,minor,800,'center');}else if(e.status==='REJECTED')CROSS(x,y,.82).forEach(p=>stroke(g,p,1,terracotta,17));else stroke(g,TICK(x,y,.82),1,GREEN,14);label(g,['单子','仓位','风险','最后一眼'][i],x,y+76,38,e?.status==='REJECTED'?terracotta:minor,800,'center');});
   else label(g,'没走到四道关那一步。',62,800,46,minor,700);
   rule(g,62,928,W-124,ink,4);
   wrapped(g,r.why??WHY[r.reason]??'一单没下。',62,1020,W-124,58,2,ink,write);
   label(g,'天亮了，散会。',W-62,H-70,42,terracotta,800,'right');
   return;
 }
 label(g,phases[phase]??'等待',62,232,92,ink,900,'left',SERIF);
 rule(g,62,282,W-124,ink,5);
 if(phase==='validation'){
   // One sheet for all four gates. Only the current gate is inked; earlier marks are already on the paper.
   const rows=genuineLayers(v),now=Number(latest?.layer);
   rows.forEach((e,i)=>{
     const y=418+i*192,L=i+1,bad=e?.status==='REJECTED';
     label(g,String(L),62,y,64,minor,900,'left',MONO);label(g,GATES[i],138,y,66,ink,800);rule(g,62,y+74,W-124,'#b1a07d',3);
     if(!e)return;
     const x=W-150;
     if(bad){const [a,b]=CROSS(x,y,1.12);if(L===now){mark(a,terracotta,24,.13,.55);mark(b,terracotta,24,.15,.08);}else{stroke(g,a,1,terracotta,24);stroke(g,b,1,terracotta,24);}}
     else if(L===now)mark(TICK(x,y,1),GREEN,17,.26);else stroke(g,TICK(x,y,1),1,GREEN,17);
   });
   if(now===4&&rows.some(e=>e?.status==='REJECTED'))write('有一道没过，就是不买。',62,1200,64,terracotta,900,'left',UI,{wait:.25,seconds:1.05});
   return;
 }
 const role=latest?.role, own=roleNames[role],tint=COLORS[role]??terracotta;
 if(own)pill(g,own,62,322,tint);
 let msg=latest?say(latest):'等人到齐。';
 if(phase==='finished')msg='这一轮没写完，不算数。';
 wrapped(g,msg,62,500,W-124,82,4,ink,write);
 const m=v.market;
 if(m){
   rule(g,62,900,W-124,ink,4);
   label(g,m.symbol??'—',62,975,56,ink,900);label(g,m.price==null?'—':Number(m.price).toLocaleString('en-US'),W-62,985,84,ink,900,'right',MONO);
   label(g,m.move5!=null?'5 分钟':'4 小时',62,1080,40,minor,700);label(g,percent(m.change4h),210,1080,44,ink,800);
   label(g,m.move24!=null?'24 小时':'1 天',m.move24!=null?470:500,1080,40,minor,700);label(g,percent(m.change1d),m.move24!=null?640:600,1080,44,ink,800);
 }
}
export function createCouncilProps({THREE,scene,decals=null,lowPower=false,reducedMotion=false}){
  // Exactly the original desk.js notebook transform, cover, curvature and footprint. No separate board.
  const root=new THREE.Group();root.name='Original notebook (bound leaf animation)';root.position.set(-6.6,0,8);root.rotation.y=.2;scene.add(root);
  const W=5,D=6.8, nx=lowPower?18:30,nz=8;
  const H=t=>.16+.42*Math.sin(Math.min(1,t*1.25)*2.4)*(1-t*.45);
  const vec=(x,y,z)=>new THREE.Vector3(x,y,z);
  const makeCanvas=()=>{const c=document.createElement('canvas');c.width=960;c.height=1280;return c;};
  const frontC=makeCanvas(),oldC=makeCanvas(),backC=makeCanvas(),leftC=makeCanvas(),blankC=makeCanvas(),fullC=makeCanvas();
  const texture=c=>{const t=new THREE.CanvasTexture(c);t.generateMipmaps=false;t.minFilter=THREE.LinearFilter;t.magFilter=THREE.LinearFilter;t.anisotropy=8;return t;};
  const originalC=makeCanvas();
  const frontT=texture(frontC),oldT=texture(oldC),backT=texture(backC),leftT=texture(leftC);
  function blank(c){const g=c.getContext('2d'),w=c.width,h=c.height;g.fillStyle='#ead8b1';g.fillRect(0,0,w,h);g.strokeStyle='#be9e7c';g.lineWidth=2;for(let y=70;y<h-40;y+=71){g.beginPath();g.moveTo(42,y);g.lineTo(w-35,y+1);g.stroke();}}
  [frontC,oldC,backC,leftC,blankC,fullC,originalC].forEach(blank);
  if(decals?.canvas&&decals.box?.page2){const a=decals.box.page2,w=decals.canvas.width,h=decals.canvas.height;originalC.getContext('2d').drawImage(decals.canvas,a[0]*w,(1-a[3])*h,(a[2]-a[0])*w,(a[3]-a[1])*h,0,0,originalC.width,originalC.height);}
  const geo=()=>{const G=new THREE.BufferGeometry(),pos=[],uv=[],ind=[];for(let j=0;j<=nz;j++)for(let i=0;i<=nx;i++){let a=i/nx,b=j/nz;pos.push(a*W,H(a)+.025,(b-.5)*D);uv.push(a,1-b);}for(let j=0;j<nz;j++)for(let i=0;i<nx;i++){let a=j*(nx+1)+i,b=a+1,c=a+nx+1,d=c+1;ind.push(a,c,b,b,c,d);}G.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));G.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));G.setIndex(ind);G.computeVertexNormals();return G;};
  const mat=(map,side=THREE.DoubleSide)=>new THREE.MeshBasicMaterial({map,side,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1});
  const mesh=(name,G,M)=>{let m=new THREE.Mesh(G,M);m.name=name;m.frustumCulled=false;m.layers.enable(1);root.add(m);return m;};
  const right=mesh('Original right page surface',geo(),mat(frontT)),left=mesh('Turned leaf back on original left page',geo(),mat(leftT)),leafG=geo(),leaf=mesh('Actual turning leaf front',leafG,mat(oldT,THREE.FrontSide)),back=mesh('Actual turning leaf reverse',leafG,mat(backT,THREE.BackSide));
  left.scale.x=-1;right.visible=left.visible=leaf.visible=back.visible=false;
  const rimG=new THREE.BufferGeometry();rimG.setAttribute('position',new THREE.Float32BufferAttribute(new Float32Array((2*(nx+nz)+1)*3),3));const rim=new THREE.Line(rimG,new THREE.LineBasicMaterial({color:0x705946}));rim.frustumCulled=false;rim.visible=false;root.add(rim);
  const pen=new THREE.Group();pen.name='Original black pen';root.add(pen);
  const origP=vec(2.4,.62,.6),parkP=vec(2.65,.19,4.12),origQ=new THREE.Quaternion().setFromAxisAngle(vec(0,1,0),.9),parkQ=new THREE.Quaternion().setFromAxisAngle(vec(0,1,0),Math.PI/2);
  const axis=vec(0,0,1);
  const writePose=(cursor)=>{const bend=smooth((cursor.z+.8)/3.5)*Math.PI/2,dir=vec(.968*Math.sin(bend),-.25,-.968*Math.cos(bend)).normalize(),tip=vec(cursor.x,surface(cursor.x,cursor.z)+.012+(cursor.lift||0),cursor.z);return {p:tip.clone().addScaledVector(dir,-2.3),q:new THREE.Quaternion().setFromUnitVectors(axis,dir),tip};};
  pen.position.copy(origP);pen.quaternion.copy(origQ);
  let flashInk=false,samePage=false,sheetPhase=null,fromP=null,fromQ=null,snap=null,view=visibleCouncil(null,'idle'),phase='idle',key='',pending=false,begin=0,lastClock=0,committedSeq=null,contentSeq=null,committedKind='note',pageReady=true,receiptReady=false,turning=false,writing=false,inkedLayer=null,hasPage=false,parked=false,scribe=null,grip=null,penTip=null,writeFrac=-1,recordEvent=false,age=0,leftSettled=false,pickingUp=false,inkPlan=planInk([]),inkState=inkAt(inkPlan,0),penContact=false,gripSide=vec(1,0,0);
  const localToWorld=v=>v.applyMatrix4(root.matrixWorld);
  const surface=(x,z)=>Math.abs(x)<=W&&Math.abs(z)<=D/2?H(Math.abs(x)/W)+.045:.025;
  const settle=(g,angle)=>{const p=g.attributes.position;for(let j=0;j<=nz;j++)for(let i=0;i<=nx;i++){const a=i/nx,b=j/nz;let th=angle+Math.sin(Math.PI*a)*Math.sin(angle)*.28*Math.sin(Math.PI*b);const x=W*a*Math.cos(th), y=H(a)+.045+W*a*Math.sin(th)+Math.sin(Math.PI*a)*Math.sin(angle)*.24; p.setXYZ(j*(nx+1)+i,x,y,(b-.5)*D);}p.needsUpdate=true;g.computeVertexNormals();if(g===leafG){const a=rimG.attributes.position,ids=[];for(let i=0;i<=nx;i++)ids.push(i);for(let j=1;j<=nz;j++)ids.push(j*(nx+1)+nx);for(let i=nx-1;i>=0;i--)ids.push(nz*(nx+1)+i);for(let j=nz-1;j>=0;j--)ids.push(j*(nx+1));ids.forEach((v,i)=>a.setXYZ(i,p.getX(v),p.getY(v)+.005,p.getZ(v)));a.needsUpdate=true;}};
  // During carrying only, prevent the original long pen from rotating through the curved notebook.
  // The writing pose is not touched: its nib must still follow the measured ink cursor exactly.
  function penSurfaceGap(p,q){const d=axis.clone().applyQuaternion(q);let gap=Infinity;for(let i=0;i<=48;i++){const a=-2+4.3*i/48,r=a<=1.7?.17:.16+(.02-.16)*(a-1.7)/.6,v=p.clone().addScaledVector(d,a);const radial=r*Math.sqrt(Math.max(0,1-d.y*d.y));gap=Math.min(gap,v.y-radial-surface(v.x,v.z));}return gap;}
  function liftTransit(p,q){const gap=penSurfaceGap(p,q);if(gap<.008)p.y+=.008-gap;}
  function setPen(p,q){pen.position.copy(p);pen.quaternion.copy(q);const dir=axis.clone().applyQuaternion(q);gripSide=vec(-dir.z,0,dir.x).normalize();penTip=p.clone().addScaledVector(dir,2.3);grip=p.clone().addScaledVector(dir,-.85).addScaledVector(gripSide,.15).add(vec(0,.08,0));}
  function beside(){const p=grip.clone().addScaledVector(gripSide,.83);p.y=surface(p.x,p.z);return p;}
  function renderBlank(){const g=frontC.getContext('2d');g.drawImage(blankC,0,0);frontT.needsUpdate=true;}
  function reset(){samePage=false;sheetPhase=null;hasPage=false;parked=false;committedSeq=null;contentSeq=null;committedKind='note';pageReady=true;receiptReady=false;turning=writing=pickingUp=penContact=false;inkPlan=planInk([]);inkState=inkAt(inkPlan,0);inkedLayer=null;right.visible=left.visible=leaf.visible=back.visible=rim.visible=false;setPen(origP,origQ);scribe=grip=null;}
  function presentTarget(){const g=fullC.getContext('2d'),runs=[];const l=view.latest;renderPaper(g,view,runs);inkPlan=planInk(runs,{width:frontC.width,height:frontC.height,worldW:W,worldD:D});inkState=inkAt(inkPlan,0);writeFrac=-1;}
  function renderReveal(state){
    // For the printed-impact frames the cross is inked near-black, so the negative turns it into the brightest thing.
    const im=impact(),flash=im!=null&&im<.17,progress=state.inkProgress;if(progress===writeFrac&&flash===flashInk)return;writeFrac=progress;flashInk=flash;const g=frontC.getContext('2d');g.drawImage(fullC,0,0);
    for(const r of inkPlan.rows){const f=r.i<state.done?1:r.i===state.line?state.fraction:0;if(f<=0)continue;if(r.path){stroke(g,r.path,f,flash?'#140c18':r.color,flash?r.w*1.7:r.w);continue;}g.save();g.font=r.font;g.textAlign='left';g.textBaseline='alphabetic';g.fillStyle=r.color;
      if(f<1){g.beginPath();g.rect(r.x-2,r.y-r.size*1.25,r.width*f+2,r.size*1.55);g.clip();}g.fillText(r.text,r.x,r.y);g.restore();}
    frontT.needsUpdate=true;
  }
  function setData(next,p){
    const v=visibleCouncil(next,p),k=JSON.stringify([next?.runId,p,v.latest?.seq,v.result]);if(k===key)return;
    if(!next||next.runId!==snap?.runId||p==='idle')reset();
    const continues=(p==='validation'&&sheetPhase==='validation'&&Number(v.latest?.layer)>1||v.mode===LIFECYCLE_MODE&&['lifecycle','finished'].includes(p)&&sheetPhase==='lifecycle')&&hasPage;
    key=k;snap=next;view=v;phase=p;const e=v.latest;
    recordEvent=!!e&&p!=='idle'&&p!=='snapshot'&&!e.phase.endsWith('_start')&& (p!=='finished'||actualResult(v));
    if(!recordEvent){committedSeq=e?.seq??null;committedKind='note';pageReady=true;receiptReady=false;turning=writing=pickingUp=penContact=false;pending=false;return;}
    samePage=continues;sheetPhase=p;pageReady=false;receiptReady=false;turning=writing=pickingUp=penContact=false;pending=true;writeFrac=-1;leftSettled=samePage;
  }
  function update(clock,ready=1){
    lastClock=clock;root.updateMatrixWorld(true);
    if(!snap||phase==='idle'){reset();return;}
    if(!recordEvent){if(!parked){setPen(origP,origQ);scribe=beside();grip=null;}return;}
    if(pending){begin=clock;pending=false;fromP=pen.position.clone();fromQ=pen.quaternion.clone();if(!samePage){const o=oldC.getContext('2d');o.drawImage(hasPage?frontC:originalC,0,0);oldT.needsUpdate=true;blank(backC);const b=backC.getContext('2d');b.save();b.translate(backC.width,0);b.scale(-1,1);b.globalAlpha=.10;b.drawImage(oldC,0,0);b.restore();backT.needsUpdate=true;}presentTarget();}
    if(ready<.999&&!reducedMotion){begin=clock;return;}
    // The four gates share a sheet: the pen stays in hand and only travels to the next row.
    // 散会时数已经写过了，不重抄一遍，笔也不动。
    const quiet=samePage&&phase==='finished',first=!parked,held=view.latest?.phase==='validation'&&Number(view.latest.layer)<4, prep=samePage?0:first?.96:.46, turn=samePage?0:.76, pickup=quiet?.01:samePage?.34:.74, pace=quiet?1e3:view.mode===LIFECYCLE_MODE?1.9:1, write=inkPlan.duration/pace, put=quiet?.01:held?.16:.52,total=prep+turn+pickup+write+put;
    age=reducedMotion?total:Math.max(0,clock-begin);
    const q=prep?cl(age/prep):1,t=turn?cl((age-prep)/turn):1,get=cl((age-prep-turn)/pickup),wr=cl((age-prep-turn-pickup)/write),end=cl((age-prep-turn-pickup-write)/put);
    turning=age>=prep&&t<1;pickingUp=t>=1&&get<1;writing=get>=1&&wr<1;penContact=false;
    if(age<prep){
      const move=first?cl(q/.68):1,walk=first?smooth(cl((q-.68)/.32)):smooth(q);
      let p=(first?origP:fromP).clone().lerp(parkP,smooth(first?move:q)),quat=(first?origQ:fromQ).clone().slerp(parkQ,smooth(first?move:q));p.y+=first?.38*Math.sin(Math.PI*move):fromP.distanceTo(parkP)>.3?.3*Math.sin(Math.PI*q):0;
      if(first&&move<1)liftTransit(p,quat);setPen(p,quat);scribe=beside().lerp(vec(4.45,.025,4.65),walk);scribe.y=surface(scribe.x,scribe.z);
      if(move>=1)grip=null;
    }
    else if(turning){
      setPen(parkP,parkQ);right.visible=true;renderReveal(inkAt(inkPlan,0));leaf.visible=back.visible=rim.visible=true;settle(leafG,Math.PI*smooth(t));
      // Touch the front-right corner, release it, then walk on the floor outside the sweep.
      scribe=vec(4.45-1.5*smooth(t),.025,4.65);grip=t<.10?vec(4.75*Math.cos(Math.PI*smooth(t)),H(.95)+4.75*Math.sin(Math.PI*smooth(t)),3.45):null;
    }else{
      if(!leftSettled){leftC.getContext('2d').drawImage(backC,0,0);leftT.needsUpdate=true;left.visible=true;leaf.visible=back.visible=rim.visible=false;leftSettled=true;}
      right.visible=true;hasPage=true;inkState=inkAt(inkPlan,wr*inkPlan.duration);
      // The same measured text cursor drives the nib's local x/z and the reveal mask.
      // During lifted line travel, inkAt returns frozen ink count and a raised nib.
      renderReveal(inkState);penContact=get>=1&&wr<1&&inkState.contact;
      const pose=writePose(inkState),p=pose.p,quat=pose.q.clone();
      if(get<1){
        // A grounded, continuous pick-up after the page has landed: approach the parked pen first,
        // then carry it in a shallow arc into exact nib contact. No instantaneous prop relocation.
        const a=samePage?fromP:parkP,b=samePage?fromQ:parkQ;p.lerp(a,1-smooth(get));quat.copy(b).slerp(pose.q.clone(),smooth(get));p.y+=(samePage?.22:.40)*Math.sin(Math.PI*get);
      }else if(wr>=1&&held){p.y+=.30*smooth(end);
      }else if(wr>=1){p.lerp(parkP,smooth(end));quat.slerp(parkQ,smooth(end));p.y+=.25*Math.sin(Math.PI*end);}
      if(get<1||wr>=1&&end<1)liftTransit(p,quat);setPen(p,quat);
      const follow=beside();
      scribe=get<1&&!samePage?vec(2.95,.025,4.65).lerp(follow,smooth(Math.min(1,get*3))):follow;scribe.y=surface(scribe.x,scribe.z);
      if(age>=total){parked=true;if(!held)grip=null;pageReady=true;committedSeq=view.latest?.seq??null;contentSeq=committedSeq;committedKind=actualResult(view)?'receipt':'note';receiptReady=actualResult(view);inkedLayer=view.latest?.phase==='validation'?view.latest.layer:null;turning=writing=pickingUp=penContact=false;inkState=inkAt(inkPlan,inkPlan.duration);renderReveal(inkState);}
    }
    root.updateMatrixWorld(true);
  }
  function projected(p,cam,visible){const q=localToWorld(p).project(cam);return {x:(q.x+1)/2,y:(1-q.y)/2,visible:!!visible&&q.z>=-1&&q.z<=1&&Math.abs(q.x)<1.04&&Math.abs(q.y)<1.04};}
  function anchors(cam){let p=projected(vec(2.5,H(.5)+.07,0),cam,hasPage&&pageReady&&recordEvent);
    return {paper:{...p,kind:committedKind,seq:committedSeq},stamp:projected(vec(0,0,0),cam,false),pageReady,turning,writing,pickingUp,penContact,inkCount:recordEvent?inkState.inkCount:0,inkTotal:recordEvent?inkPlan.totalChars:0,inkProgress:recordEvent?inkState.inkProgress:0,penResting:recordEvent&&pageReady&&parked,penHeld:recordEvent&&pageReady&&view.latest?.phase==='validation'&&Number(view.latest.layer)<4,layer:view.latest?.phase==='validation'?Number(view.latest.layer):0,receiptReady};}
  // Seconds since the red cross landed on the page (second stroke), for the camera and the room to react to.
  function impact(){
    if(view.latest?.phase!=='validation'||view.latest?.status!=='REJECTED'||pending||reducedMotion)return null;
    const last=inkPlan.steps.filter(s=>s.kind==='write'&&inkPlan.rows[s.i].path).at(-1);if(!last)return null;
    const at=(samePage?.34:1.96)+last.end;return age>=at?age-at:null;
  }
  // What the hand is doing right now, in words the sound engine understands.
  function cue(){
    const row=inkPlan.rows[inkState.line],path=!!row?.path,v=view.latest,bad=v?.status==='REJECTED'&&v?.phase==='validation';
    return {layer:v?.phase==='validation'?Number(v.layer):0,mark:path?(bad?'cross':'tick'):null,markLine:inkState.line,impact:impact(),holding:bad&&!pending&&writing&&!penContact&&impact()==null,putting:recordEvent&&!pending&&!(v?.phase==='validation'&&Number(v.layer)<4)&&hasPage&&!turning&&!pickingUp&&!writing&&!penContact&&!pageReady&&age>1};
  }
  function focus(){return localToWorld(vec(2.5,H(.5)+.05,0));}
  function writer(){if(!scribe){const d=origP.clone().add(vec(.65,0,.75));d.y=surface(d.x,d.z);return {position:localToWorld(d),grip:null,turning:false,writing:false};}return {position:localToWorld(scribe.clone()),grip:grip?localToWorld(grip.clone()):null,penTip:penTip?localToWorld(penTip.clone()):null,turning,writing};}
  return {setData,update,anchors,focus,impact,writer,pen,bookRoot:root,debug:()=>({phase,kind:committedKind,eventSeq:committedSeq,pageSeq:committedSeq,contentSeq,pageReady,turning,writing,receiptReady,stampVisible:false,stampInk:inkedLayer,geometry:'Bound notebook page grid',bookRoot:root.position.toArray(),pickingUp,penContact,inkCursor:{line:inkState.line,index:inkState.index,total:inkState.total,x:inkState.x,z:inkState.z,contact:penContact},inkCount:inkState.inkCount,inkTotal:inkPlan.totalChars,inkProgress:inkState.inkProgress,inkRuns:inkPlan.rows.map(r=>r.text),inkDuration:inkPlan.duration,...cue(),faceClearance:grip&&scribe?Math.abs((scribe.x-grip.x)*gripSide.x+(scribe.z-grip.z)*gripSide.z)-.5:null,penCenter:pen.position.toArray(),penSurfaceGap:penSurfaceGap(pen.position,pen.quaternion),penTip:penTip?.toArray(),penGrip:grip?.toArray(),clock:lastClock,age})};
}
