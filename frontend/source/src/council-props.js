// 原始摊开笔记本：固定书脊，翻动旧页，原笔记入实际事件。
// 只呈现导演已经交付的事件与结果，不模拟、不推算真实账户/订单。
import { visibleCouncil } from './council-textures.js';
import { planInk, inkAt } from './council-ink.js';
const UI='UI,"PingFang SC","Noto Sans SC",sans-serif';
const SERIF='Serif,"Songti SC",serif';
const MONO='"SF Mono",Menlo,Consolas,monospace';
const ink='#302334', minor='#776659', terracotta='#9d483b', kraft='#e6d5ad', paper='#f3e5c6';
const roleNames={ A:'市场分析员',B:'风险审查员',C:'最终裁决员' };
const COLORS={A:'#38658a',B:'#71618d',C:'#a76436'};
const phases={idle:'准备开会',snapshot:'资料入场',A:'市场分析',B:'风险复核',C:'最终裁决',validation:'原引擎校验',finished:'会议记录',error:'安全停止'};
const clean=v=>v===null||v===undefined||v===''?'—':String(v).replace(/[\u0000-\u001f\u007f]/g,' ').slice(0,290);
const percent=v=>v==null||v===''||!Number.isFinite(Number(v))?'—':'≈'+Number(v).toFixed(2)+'%';
const cl=(x,a=0,b=1)=>Math.max(a,Math.min(b,x)), smooth=x=>{x=cl(x);return x*x*(3-2*x);};
function label(g,v,x,y,size=48,color=ink,weight=600,align='left',family=UI){g.textBaseline='alphabetic';g.textAlign=align;g.font=`${weight} ${size}px ${family}`;g.fillStyle=color;g.fillText(clean(v),x,y);}
function rule(g,x,y,w,col='#b1a07d',h=3){g.fillStyle=col;g.fillRect(x,y,w,h);}
function wrapped(g,text,x,y,w,size=48,limit=5,color=ink,draw=null){
  g.font=`600 ${size}px ${UI}`;g.textBaseline='alphabetic';g.textAlign='left';g.fillStyle=color;
  let lines=[],buf='';for(const ch of [...clean(text)]){if(buf&&g.measureText(buf+ch).width>w){lines.push(buf);buf=ch;}else buf+=ch;}if(buf)lines.push(buf);
  if(lines.length>limit){lines=lines.slice(0,limit);let end=lines[limit-1];while(end&&g.measureText(end+'…').width>w)end=end.slice(0,-1);lines[limit-1]=end+'…';}
  lines.forEach((line,i)=>draw?draw(line,x,y+i*size*1.27,size,color,600):g.fillText(line,x,y+i*size*1.27));return y+lines.length*size*1.27;
}
function pill(g,s,x,y,col=ink){g.font=`800 32px ${UI}`;const w=Math.min(450,g.measureText(clean(s)).width+48);g.strokeStyle=col;g.lineWidth=3;g.strokeRect(x,y,w,48);label(g,s,x+24,y+34,32,col,800);}
function actualResult(v){
 const r=v.result, count=n=>n!==null&&n!==undefined&&n!==''&&Number.isInteger(Number(n))&&Number(n)>=0;
 return v.phase==='finished'&&v.latest?.phase==='finished'&&!!r&&!!r.outcome&&!!r.decision&&count(r.orders)&&count(r.fills)&&r.balance!==null&&r.balance!==undefined&&r.balance!==''&&Number.isFinite(Number(r.balance))&&r.executionCalled===false&&r.virtualOrderCreated===false;
}
function genuineLayers(v){
 const list=actualResult(v)&&Array.isArray(v.result.validation)?v.result.validation:v.events.filter(e=>e.phase==='validation');
 return [1,2,3,4].map(i=>list.filter(l=>Number(l.layer)===i).at(-1)??null);
}
function stampInk(g,layer,x,y){
 if(!layer||!['READY','REJECTED'].includes(layer.status))return;
 const status=layer.status, col=status==='READY'?'#52674d':terracotta;
 g.save();g.translate(x,y);g.rotate(-.13);g.strokeStyle=col;g.lineWidth=8;g.beginPath();g.roundRect(-123,-65,246,130,10);g.stroke();g.lineWidth=2;g.strokeRect(-111,-53,222,106);
 label(g,'L'+layer.layer+' 原引擎',0,-8,34,col,800,'center');label(g,status==='READY'?'已就绪':'已拒绝',0,38,40,col,800,'center');g.restore();
}
const resultName={REJECTED:'拒绝',HOLD:'观望',APPROVED:'批准'};
function renderPaper(g,v,stamp,runs=[]){
 const write=(v,x,y,size=48,color=ink,weight=600,align='left',family=UI)=>{const text=clean(v),font=weight+' '+size+'px '+family;g.font=font;const chars=Array.from(text),width=g.measureText(text).width,left=align==='right'?x-width:align==='center'?x-width/2:x;const edges=chars.map((_,i)=>g.measureText(chars.slice(0,i+1).join('')).width);runs.push({text,chars,edges,x:left,y,size,font,color,width});};
 const W=g.canvas.width,H=g.canvas.height;
 const grad=g.createLinearGradient(0,0,W,H);grad.addColorStop(0,'#fff3d7');grad.addColorStop(.63,paper);grad.addColorStop(1,'#e9d3ac');g.fillStyle=grad;g.fillRect(0,0,W,H);
 // 细小印刷点与印刷栏线，底色纹理保持漫画纸感，不使用真实文档或随机图标。
 g.fillStyle='rgba(94,67,55,.065)';for(let y=12;y<H;y+=12)for(let x=12+(y%24?6:0);x<W;x+=12){if((x*7+y*13)%17<4)g.fillRect(x,y,1.5,1.5);}
 g.strokeStyle='rgba(133,106,79,.22)';g.lineWidth=2;for(let y=111;y<H-35;y+=72){g.beginPath();g.moveTo(35,y);g.lineTo(W-30,y);g.stroke();} g.strokeStyle='#bf7a69';g.beginPath();g.moveTo(37,26);g.lineTo(37,H-26);g.stroke();
 rule(g,62,105,W-124,ink,6);label(g,'PAPER COUNCIL  /  离线合成测试',62,78,34,terracotta,900);label(g,'原笔记本',W-62,78,31,minor,700,'right');
 const isReceipt=actualResult(v), latest=v.latest, phase=v.phase, r=v.result;
 if(isReceipt){
   label(g,'会议记录',62,206,84,ink,900,'left',SERIF);
   const verdict=resultName[r.outcome]??clean(r.outcome);write(verdict+' · '+clean(r.outcome),62,288,56,r.outcome==='REJECTED'?terracotta:'#515f4b',800);
   write('决策 '+clean(r.decision),W-62,285,45,ink,800,'right',MONO);
   rule(g,62,315,W-124,ink,6);
   label(g,'纸面订单',62,373,36,minor,800);label(g,'成交',355,373,36,minor,800);label(g,'余额 / USDT',W-140,373,35,minor,800,'right');
   write(r.orders,62,450,77,ink,900,'left',MONO);write(r.fills,355,450,77,ink,900,'left',MONO);write(r.balance,W-140,450,64,ink,900,'right',MONO);
   rule(g,62,500,W-124,ink,5);label(g,'原引擎 · 前页校验汇总',62,560,50,ink,800);
   const rows=genuineLayers(v); rows.forEach((entry,i)=>{
     const y=638+i*104;label(g,'L'+(i+1),62,y,43,ink,800,'left',MONO);
     if(entry)write(entry.status,194,y,42,entry.status==='REJECTED'?terracotta:'#52674d',800);else label(g,'未执行',194,y,42,minor,800);
     if(entry?.reason) {const text=clean(entry.reason);g.save();g.beginPath();g.rect(60,y+9,W-120,37);g.clip();label(g,text,62,y+37,29,minor,500,'left',MONO);g.restore();}
     rule(g,62,y+54,W-124);
   });
   const roles=[...new Set((Array.isArray(r.calls)?r.calls:[]).map(a=>a.role).filter(x=>roleNames[x]))];
   label(g,'实际调用：'+(roles.length?roles.join(' / '):'—'),62,1110,37,ink,700);
   if(r.reason)wrapped(g,r.reason,62,1163,W-124,30,1,minor,write);
   label(g,r.executionCalled===false?'执行层未调用 · 仅测试记录':'执行层状态未核验',62,H-63,33,terracotta,700);
   return;
 }
 label(g,phases[phase]??'等待',62,216,78,ink,900,'left',SERIF);
 const role=latest?.role, own=roleNames[role];const tint=COLORS[role]??terracotta;
 if(own) pill(g,role+'　'+own,62,254,tint);else pill(g,phase==='snapshot'?'后台快照':phase==='validation'?'验证记录':'本轮流程',62,254,tint);
 const seq=latest?.seq;label(g,seq==null?'待启动':'#'+String(seq).padStart(2,'0'),W-62,291,39,minor,800,'right',MONO);
 rule(g,62,327,W-124,ink,5);
 let msg=latest?.text??'等待本地会议事件。人物仅为漫画演绎；未执行任何订单。';
 if(phase==='finished'&&!isReceipt)msg='尚无可核验的最终结果，本次不生成会议记录。';
 label(g,phase==='validation'?'本次校验':'会议笔记',62,388,37,minor,800);
 wrapped(g,msg,62,458,W-124,58,6,ink,write);
 const m=v.market;
 if(phase==='validation'){
   label(g,'前页核对 / 当前层落笔',62,850,40,minor,900);rule(g,62,869,W-124,ink,4);
   const rows=genuineLayers(v);rows.forEach((item,i)=>{const y=925+i*63;label(g,'L'+(i+1),62,y,34,ink,800,'left',MONO);if(item&&Number(item.layer)===Number(latest?.layer))write(item.status,310,y,36,item.status==='REJECTED'?terracotta:'#52674d',800);else label(g,item?.status??'未执行',310,y,36,item?.status==='REJECTED'?terracotta:item?.status==='READY'?'#52674d':minor,800);});
   // Actual row statuses above are the written marks; no redundant footer stamp.

 }else if(m){
   label(g,'合成行情快照',62,850,39,minor,900);rule(g,62,869,W-124,ink,4);
   label(g,m.symbol??'—',62,935,58,ink,900);label(g,m.price,W-62,935,54,ink,800,'right',MONO);
   label(g,'4H ',62,1004,32,minor,700);label(g,percent(m.change4h),130,1004,35,ink,800);
   label(g,'1D ',500,1004,32,minor,700);label(g,percent(m.change1d),568,1004,35,ink,800);
 } else {
   label(g,'合成资料尚未进入',62,934,39,minor,700);
 }
 rule(g,62,H-132,W-124,ink,4);label(g,'仅展示会议与校验 · 非实时行情 · 无真实下单',62,H-78,32,terracotta,800);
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
  let snap=null,view=visibleCouncil(null,'idle'),phase='idle',key='',pending=false,begin=0,lastClock=0,committedSeq=null,contentSeq=null,committedKind='note',pageReady=true,receiptReady=false,turning=false,writing=false,inkedLayer=null,hasPage=false,parked=false,scribe=null,grip=null,penTip=null,writeFrac=-1,recordEvent=false,age=0,leftSettled=false,pickingUp=false,inkPlan=planInk([]),inkState=inkAt(inkPlan,0),penContact=false,gripSide=vec(1,0,0);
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
  function reset(){hasPage=false;parked=false;committedSeq=null;contentSeq=null;committedKind='note';pageReady=true;receiptReady=false;turning=writing=pickingUp=penContact=false;inkPlan=planInk([]);inkState=inkAt(inkPlan,0);inkedLayer=null;right.visible=left.visible=leaf.visible=back.visible=rim.visible=false;setPen(origP,origQ);scribe=grip=null;}
  function presentTarget(){const g=fullC.getContext('2d'),runs=[];const l=view.latest;renderPaper(g,view,l?.phase==='validation'?l:null,runs);inkPlan=planInk(runs,{width:frontC.width,height:frontC.height,worldW:W,worldD:D});inkState=inkAt(inkPlan,0);writeFrac=-1;}
  function renderReveal(state){
    const progress=state.inkProgress;if(progress===writeFrac)return;writeFrac=progress;const g=frontC.getContext('2d');g.drawImage(fullC,0,0);
    for(const r of inkPlan.rows){const f=r.i<state.done?1:r.i===state.line?state.fraction:0;if(f<=0)continue;g.save();g.font=r.font;g.textAlign='left';g.textBaseline='alphabetic';g.fillStyle=r.color;
      if(f<1){g.beginPath();g.rect(r.x-2,r.y-r.size*1.25,r.width*f+2,r.size*1.55);g.clip();}g.fillText(r.text,r.x,r.y);g.restore();}
    frontT.needsUpdate=true;
  }
  function setData(next,p){
    const v=visibleCouncil(next,p),k=JSON.stringify([next?.runId,p,v.latest?.seq,v.result]);if(k===key)return;
    if(!next||next.runId!==snap?.runId||p==='idle')reset();
    key=k;snap=next;view=v;phase=p;const e=v.latest;
    recordEvent=!!e&&p!=='idle'&&p!=='snapshot'&&!e.phase.endsWith('_start')&& (p!=='finished'||actualResult(v));
    if(!recordEvent){committedSeq=e?.seq??null;committedKind='note';pageReady=true;receiptReady=false;turning=writing=pickingUp=penContact=false;pending=false;return;}
    pageReady=false;receiptReady=false;turning=writing=pickingUp=penContact=false;pending=true;writeFrac=-1;leftSettled=false;
  }
  function update(clock,ready=1){
    lastClock=clock;root.updateMatrixWorld(true);
    if(!snap||phase==='idle'){reset();return;}
    if(!recordEvent){if(!parked){setPen(origP,origQ);scribe=beside();grip=null;}return;}
    if(pending){begin=clock;pending=false;const o=oldC.getContext('2d');o.drawImage(hasPage?frontC:originalC,0,0);oldT.needsUpdate=true;blank(backC);const b=backC.getContext('2d');b.save();b.translate(backC.width,0);b.scale(-1,1);b.globalAlpha=.10;b.drawImage(oldC,0,0);b.restore();backT.needsUpdate=true;presentTarget();}
    if(ready<.999&&!reducedMotion){begin=clock;return;}
    const first=!parked, prep=first?.96:.42, turn=.76, pickup=.74, write=inkPlan.duration, put=.52,total=prep+turn+pickup+write+put;
    age=reducedMotion?total:Math.max(0,clock-begin);
    const q=cl(age/prep),t=cl((age-prep)/turn),get=cl((age-prep-turn)/pickup),wr=cl((age-prep-turn-pickup)/write),end=cl((age-prep-turn-pickup-write)/put);
    turning=age>=prep&&t<1;pickingUp=t>=1&&get<1;writing=get>=1&&wr<1;penContact=false;
    if(age<prep){
      const move=first?cl(q/.68):1,walk=first?smooth(cl((q-.68)/.32)):smooth(q);
      let p=origP.clone().lerp(parkP,smooth(move)),quat=origQ.clone().slerp(parkQ,smooth(move));p.y+=first?.38*Math.sin(Math.PI*move):0;
      if(first&&move<1)liftTransit(p,quat);setPen(p,quat);scribe=beside().lerp(vec(4.45,.025,4.65),walk);scribe.y=surface(scribe.x,scribe.z);
      if(move>=1)grip=null;
    }
    else if(turning){
      setPen(parkP,parkQ);right.visible=true;renderReveal(inkAt(inkPlan,0));leaf.visible=back.visible=rim.visible=true;settle(leafG,Math.PI*smooth(t));
      // Touch the front-right corner, release it, then walk on the floor outside the sweep.
      scribe=vec(4.45-1.5*smooth(t),.025,4.65);grip=t<.10?vec(4.75*Math.cos(Math.PI*smooth(t)),H(.95)+4.75*Math.sin(Math.PI*smooth(t)),3.45):null;
    }else{
      if(!leftSettled){leftC.getContext('2d').drawImage(backC,0,0);leftT.needsUpdate=true;left.visible=true;leaf.visible=back.visible=rim.visible=false;leftSettled=true;}
      right.visible=true;hasPage=true;inkState=inkAt(inkPlan,wr*write);
      // The same measured text cursor drives the nib's local x/z and the reveal mask.
      // During lifted line travel, inkAt returns frozen ink count and a raised nib.
      renderReveal(inkState);penContact=get>=1&&wr<1&&inkState.contact;
      const pose=writePose(inkState),p=pose.p,quat=pose.q.clone();
      if(get<1){
        // A grounded, continuous pick-up after the page has landed: approach the parked pen first,
        // then carry it in a shallow arc into exact nib contact. No instantaneous prop relocation.
        p.lerp(parkP,1-smooth(get));quat.copy(parkQ).slerp(pose.q.clone(),smooth(get));p.y+=.40*Math.sin(Math.PI*get);
      }else if(wr>=1){p.lerp(parkP,smooth(end));quat.slerp(parkQ,smooth(end));p.y+=.25*Math.sin(Math.PI*end);}
      if(get<1||wr>=1&&end<1)liftTransit(p,quat);setPen(p,quat);
      const follow=beside();
      scribe=get<1?vec(2.95,.025,4.65).lerp(follow,smooth(Math.min(1,get*3))):follow;scribe.y=surface(scribe.x,scribe.z);
      if(age>=total){parked=true;grip=null;pageReady=true;committedSeq=view.latest?.seq??null;contentSeq=committedSeq;committedKind=actualResult(view)?'receipt':'note';receiptReady=actualResult(view);inkedLayer=view.latest?.phase==='validation'?view.latest.layer:null;turning=writing=pickingUp=penContact=false;inkState=inkAt(inkPlan,inkPlan.duration);renderReveal(inkState);}
    }
    root.updateMatrixWorld(true);
  }
  function projected(p,cam,visible){const q=localToWorld(p).project(cam);return {x:(q.x+1)/2,y:(1-q.y)/2,visible:!!visible&&q.z>=-1&&q.z<=1&&Math.abs(q.x)<1.04&&Math.abs(q.y)<1.04};}
  function anchors(cam){let p=projected(vec(2.5,H(.5)+.07,0),cam,hasPage&&pageReady&&recordEvent);
    return {paper:{...p,kind:committedKind,seq:committedSeq},stamp:projected(vec(0,0,0),cam,false),pageReady,turning,writing,pickingUp,penContact,inkCount:recordEvent?inkState.inkCount:0,inkTotal:recordEvent?inkPlan.totalChars:0,inkProgress:recordEvent?inkState.inkProgress:0,penResting:recordEvent&&pageReady&&parked,receiptReady};}
  function focus(){return localToWorld(vec(2.5,H(.5)+.05,0));}
  function writer(){if(!scribe){const d=origP.clone().add(vec(.65,0,.75));d.y=surface(d.x,d.z);return {position:localToWorld(d),grip:null,turning:false,writing:false};}return {position:localToWorld(scribe.clone()),grip:grip?localToWorld(grip.clone()):null,penTip:penTip?localToWorld(penTip.clone()):null,turning,writing};}
  return {setData,update,anchors,focus,writer,pen,bookRoot:root,debug:()=>({phase,kind:committedKind,eventSeq:committedSeq,pageSeq:committedSeq,contentSeq,pageReady,turning,writing,receiptReady,stampVisible:false,stampInk:inkedLayer,geometry:'Bound notebook page grid',bookRoot:root.position.toArray(),pickingUp,penContact,inkCursor:{line:inkState.line,index:inkState.index,total:inkState.total,x:inkState.x,z:inkState.z,contact:penContact},inkCount:inkState.inkCount,inkTotal:inkPlan.totalChars,inkProgress:inkState.inkProgress,inkRuns:inkPlan.rows.map(r=>r.text),inkDuration:inkPlan.duration,faceClearance:grip&&scribe?Math.abs((scribe.x-grip.x)*gripSide.x+(scribe.z-grip.z)*gripSide.z)-.5:null,penCenter:pen.position.toArray(),penSurfaceGap:penSurfaceGap(pen.position,pen.quaternion),penTip:penTip?.toArray(),penGrip:grip?.toArray(),clock:lastClock,age})};
}
