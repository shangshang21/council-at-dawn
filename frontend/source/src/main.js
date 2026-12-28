import * as THREE from 'three'; import * as S from './ink.js'; import { C } from './pal.js'; import { noiseTexture } from './textures.js'; import { lineGeometry } from './kit.js'; import { build, roll, notebookPen, laptopLid, lidNote, hingeM, NOTE_AT, LAP, PH, MON, lidM, phM, monM } from './desk.js'; import { phone } from './phone.js'; import { market, HZ } from './market.js'; import { monitor, decals, shout, tag } from './tex.js'; import * as pg from './page.js'; import * as f from './film.js'; import { councilPhone, councilMonitor, councilLaptop, councilSnow, visibleCouncil } from './council-textures.js'; import { createCouncilProps } from './council-props.js'; import { createCouncilAmbient } from './council-ambient.js'; import { COUNCIL_SEATS,supportAt,councilIntro,exchangeCue } from './council-motion.js';
import { archiveActing, ACTOR_ROLES } from './archive-acting.js';
import { lifecycleActing,LIFECYCLE_MODE } from './lifecycle.js';
import { sceneFor, markFor, beat, lidClose, noteFall, SHOTS } from './lifecycle-stage.js';
THREE.ColorManagement.enabled = false; const V = (c) => new THREE.Vector3(...c), { T, cl, ss, mix } = f;
const tex = (c, mip = true) => { const t = new THREE.CanvasTexture(c); t.generateMipmaps = mip; t.minFilter = mip ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter; t.anisotropy = 16; return t; };
export { pg };
export async function scene(cv, opt = {}) {
  const r = new THREE.WebGLRenderer({ canvas: cv, antialias: false, preserveDrawingBuffer: !!opt.rec, powerPreference: 'high-performance' }); r.outputColorSpace = THREE.LinearSRGBColorSpace; r.autoClear = false;
  const council = opt.council === true; let councilSnapshot = null, councilPhase = 'idle', councilKey = null;
  const D = decals({council}), N = council ? (opt.lowPower ? 512 : opt.small ? 1024 : 1536) : 2048, rt = new THREE.WebGLRenderTarget(N, N, { depthTexture: new THREE.DepthTexture(N, N, THREE.UnsignedIntType), minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
  const cam = new THREE.PerspectiveCamera(30, 1, .3, 200), sc = new THREE.Scene(), LAMP = new THREE.Vector3(-7.0, 11.0, -4.4), lid = lidM(), pm = phM(), mm = monM(), n3 = (m) => new THREE.Vector3(0, 0, 1).transformDirection(m), up = new THREE.Vector3(0, 1, 0), at = (m, x, y, z) => new THREE.Vector3(x, y, z).applyMatrix4(m);
  const u = { uFrame: { value: 0 }, uTime: { value: 0 }, uRes: { value: new THREE.Vector2(1, 1) }, uPx: { value: 1 }, uNoise: { value: noiseTexture() }, uDecal: { value: tex(D.canvas) }, uShadow: { value: rt.depthTexture }, uShadowM: { value: new THREE.Matrix4() }, uShadowOn: { value: 1 }, uInk: { value: V(C.ink) }, uPaper: { value: V(C.paper) }, uChalk: { value: V(C.paper) }, uNight: { value: 1 }, uHatch: { value: 1 }, uDay: { value: 0 }, uFeet: { value: Array.from({ length: 4 }, () => new THREE.Vector4()) }, uPh: { value: new THREE.Vector4(PH.x, PH.z, Math.cos(PH.ry), Math.sin(PH.ry)) }, uKey: { value: Array.from({ length: 6 }, () => new THREE.Vector2(-1, 0)) },
    uDraw: { value: 1 }, uBoil: { value: 1 }, uMis: { value: .6 }, uWide: { value: 1 }, uBias: { value: .09 }, uLineA: { value: 1 }, uHullPx: { value: 2.3 }, uHullBack: { value: .05 }, uHullShow: { value: 1 }, uPool: { value: new THREE.Vector4(-1.4, 3.0, 11.2, 1) }, uLampP: { value: LAMP }, uLampC: { value: new THREE.Vector3(1.06, .99, .84) },
    uScrP: { value: [at(lid, 0, 3.3, 0), at(mm, 0, 6, .2), at(pm, 0, .4, 0)].map((p, i) => new THREE.Vector4(p.x, p.y, p.z, [9, 17, 10][i])) }, uScrN: { value: [n3(lid), n3(mm), up] }, uScrC: { value: [new THREE.Vector3(.80, .92, 1.0), new THREE.Vector3(1.0, .52, .52), new THREE.Vector3(.5, .7, .8)] } };
  const councilProps = council ? createCouncilProps({THREE,scene:sc,decals:D,lowPower:opt.lowPower,reducedMotion:opt.reducedMotion}) : null;
  const councilAmbient = council ? createCouncilAmbient({THREE,scene:sc,uniforms:u,lowPower:opt.lowPower,reducedMotion:opt.reducedMotion}) : null;
  const mat = (vs, fs, o = {}, x = {}) => new THREE.ShaderMaterial({ vertexShader: vs, fragmentShader: fs, uniforms: { ...u, ...x }, ...o }), add = (g, m, o = {}, p = sc) => { const e = new THREE.Mesh(g, m); e.frustumCulled = false; if (o.sh !== 0) e.layers.enable(1); p.add(e); return e; };
  const k = build(D.box,{movingPen:council,movingLid:council}), fill = mat(S.fillVS, S.fillFS, { polygonOffset: true, polygonOffsetFactor: 1.2, polygonOffsetUnits: 2, side: THREE.DoubleSide }), tr = f.tracks();
  add(k.geometry('flat'), fill); const rg = k.geometry('round'); add(rg, fill); add(rg, mat(S.hullVS, S.hullFS, { side: THREE.BackSide }), { sh: 0 }); add(lineGeometry(k.lines, { order: false, seg: 3 }), mat(S.lineVS, S.lineFS, { transparent: true, depthWrite: false, side: THREE.DoubleSide }), { sh: 0 }).renderOrder = 2;
  const prop=(p,root)=>{add(p.geometry('flat'),fill,{},root);if(p.round.p.length){const pr=p.geometry('round');add(pr,fill,{},root);add(pr,mat(S.hullVS,S.hullFS,{side:THREE.BackSide}),{sh:0},root);}add(lineGeometry(p.lines,{order:false,seg:3}),mat(S.lineVS,S.lineFS,{transparent:true,depthWrite:false,side:THREE.DoubleSide,defines:{DYN:1}},{uObj:{value:new THREE.Vector2()}}),{sh:0},root).renderOrder=2;}; // 活动件的墨线要跟着物体走
  const lidG=new THREE.Group(),noteG=new THREE.Group();lidG.matrixAutoUpdate=noteG.matrixAutoUpdate=false;
  if(council){prop(notebookPen(),councilProps.pen);sc.add(lidG,noteG);prop(laptopLid(),lidG);prop(lidNote(D.box),noteG);}
  const screen = (t, w, h, m, x, y, z, flat) => { const e = add(new THREE.PlaneGeometry(w, h), mat(S.scrVS, S.scrFS, { polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 }, { map: { value: t }, uOn: { value: 1 } }), { sh: 0 }); e.renderOrder = 1; e.matrixAutoUpdate = false; e.matrix.copy(m).multiply(new THREE.Matrix4().makeTranslation(x, y, z)); if (flat) e.matrix.multiply(new THREE.Matrix4().makeRotationX(-Math.PI / 2)); screens.push(e); return e.material.uniforms; }, screens = [];
  const st0 = { gone: [0, 0, 0], life: [0, 0, 0], ring: [0, 0, 0], tape: 0, cur: 1 };
  const cg = (w,h,k) => {const c=document.createElement('canvas');c.width=Math.round(w*k);c.height=Math.round(h*k);const g=c.getContext('2d');g.scale(k,k);return g;};
  const KQ = opt.small ? (council ? .75 : .62) : 1, LG = council ? cg(2048,1280,KQ) : null, MG = cg(1080,1920,KQ), PG = cg(1170,2532,KQ);
  const laptopActors = council ? [0,1,2].map(i=>pg.sticker(i,0,0,1)) : [];
  const ST = tex(council ? LG.canvas : pg.screen(st0)), MT = tex(MG.canvas), PTX=tex(PG.canvas);
  screen(ST, LAP.sw, LAP.sh, lid, 0, 3.52, .03);
  if(council) {councilLaptop(LG,null,'idle',laptopActors); councilMonitor(MG,null,'idle'); counselRefreshPhone();}
  else {monitor(MG,market(0));phone(PG,{});}
  function counselRefreshPhone() {councilPhone(PG,councilSnapshot,councilPhase);}
  screen(MT, MON.w, MON.w / 1080 * 1920 * .985, mm, 0, 6.28, .02);
  const PW = PH.w - .26, PU = screen(PTX, PW, PW * 2532 / 1170, pm, 0, PH.h + .012, 0, 1), PST = { c: {}, ct: { toast: '已撤单' }, cp: { open: 1, cancel: 1 }, o: { open: 1 }, ot: { open: 1, toast: '下单成功' }, bp: { buy: 1 } }; let pk0 = '', mk0 = -1, stopAt = null;
  // 手机上的钟和电量：越吵越晚，越吵越没电
  const CLK = [[0, 17, 4], [15.8, 18, 4], [18, 18, 3], [20.2, 19, 3], [21.9, 20, 2], [25.4, 21, 2], [29.6, 23, 2], [31.2, 24, 1]];
  // ── 三张贴纸 ──
  const cache = {}, stx = (i, m, torn) => cache[[i, m, torn]] ||= tex(pg.sticker(i, m, torn)), light = { uUnder: { value: new THREE.Vector4(0, 0, 0, .001) }, uUnderC: { value: V([1, 1, 1]) }, uLit: { value: 1 } };
  const mirrors = [], REF = new THREE.Matrix4().makeTranslation(0, PH.h + .02, 0).multiply(new THREE.Matrix4().makeScale(1, -1, 1)).multiply(new THREE.Matrix4().makeTranslation(0, -PH.h - .02, 0));
  const mk = (g, map, par, x = {}) => { const un = { map: { value: map }, uCurl: { value: 60 }, uBend: { value: 0 }, uPeel: { value: new THREE.Vector4(0, 0, 1, .6) }, uUnder: { value: new THREE.Vector4() }, uUnderC: { value: V([1, 1, 1]) }, uLit: light.uLit, ...x }, e = add(g, mat(S.stkVS, S.stkFS, { side: THREE.DoubleSide }, un), {}, par); Object.assign(un, { uZ: { value: 0 }, uSide: { value: 0 }, uMir: { value: 0 }, uFoot: { value: PH.h + .02 } }); Object.assign(e.material.uniforms, un); e.renderOrder = 3; e.userData = { u: un, dep: mat(S.stkVS, S.stkDepthFS, { side: THREE.DoubleSide }, un), side: [] };
    for (let i = 1; i <= 5; i++) { const q = add(g, mat(S.stkVS, S.stkFS, { side: THREE.DoubleSide }, { ...un, uZ: { value: i * 3.4 }, uSide: { value: i === 5 ? 1.01 : 1.6 } }), { sh: 0 }, e); q.renderOrder = 3; e.userData.side.push(q); }
    const q = add(g, mat(S.stkVS, S.stkFS, { side: THREE.DoubleSide, blending: THREE.CustomBlending, depthTest: false, depthWrite: false }, { ...un, uMir: { value: 1 } }), { sh: 0 }); q.renderOrder = 2; q.matrixAutoUpdate = false; e.userData.mir = q; mirrors.push(e); return e; };
  const who = pg.BOX.map((b, i) => { const w = b.x1 - b.x0, h = b.y1 - b.y0, g = new THREE.PlaneGeometry(w, h, 24, 24); g.translate((b.x0 + b.x1) / 2 - b.cx, h / 2 - pg.PAD, 0); const G = new THREE.Group(); G.rotation.order = 'YXZ'; sc.add(G); return { G, m: mk(g, stx(i, 0), G), i, w, h }; });
  const ag = new THREE.PlaneGeometry(230, 130, 10, 1); ag.translate(95, 0, 0); const armT = [tex(pg.arm(0)), tex(pg.arm(1))]; const aL = mk(ag, armT[0], who[1].G), aR = mk(ag, armT[0], who[1].G), aF = mk(ag, armT[1], sc); aF.rotation.order = 'YXZ'; for (const a of [aL, aR, aF]) a.userData.u.uCurl.value = 0;
  const tg = new THREE.PlaneGeometry(128, 58, 12, 1), tp = mk(tg, tex(pg.tapeSticker()), who[1].G), tF = mk(new THREE.PlaneGeometry(1, 1, 30, 1), tex(pg.strip()), sc); tp.userData.u.uCurl.value = tF.userData.u.uCurl.value = 0; tF.userData.side.forEach(q => q.visible = false); tF.userData.u.uSide.value = -1; tF.material.uniforms.uSide.value = -1; const tS = mk(new THREE.PlaneGeometry(1, 1, 40, 1), tF.userData.u.map.value, sc); tS.userData.u.uCurl.value = 0; tS.userData.u.uSide.value = tS.material.uniforms.uSide.value = -1; tS.userData.side.forEach(q => q.visible = false);
  const rk = roll(), RG = new THREE.Group(), dy = { uObj: { value: new THREE.Vector2() } }; sc.add(RG); { const a = rk.geometry('flat'), b = rk.geometry('round'); add(a, fill, {}, RG); add(b, fill, {}, RG); add(b, mat(S.hullVS, S.hullFS, { side: THREE.BackSide, defines: { DYN: 1 } }, dy), { sh: 0 }, RG); add(lineGeometry(rk.lines, { order: false, seg: 3 }), mat(S.lineVS, S.lineFS, { transparent: true, depthWrite: false, side: THREE.DoubleSide, defines: { DYN: 1 } }, dy), { sh: 0 }, RG).renderOrder = 2; }
  // ── 漫画字 ──
  const SH = council ? [] : f.shouts().concat([{ s: '刺啦', c: '#f2cf63', t: T.RIP + .04, d: .62, p: f.on(560, 600, 2.6), k: .92, rz: .16, top: 1 }]), sT = {}, sm = SH.map(q => { const c = sT[q.s + q.c] ||= tex(q.tag ? tag(q.s, q.c) : shout(q.s, q.c, q.o)), w = c.image.width, h = c.image.height, e = add(new THREE.PlaneGeometry(w * .0062, h * .0062), new THREE.MeshBasicMaterial({ map: c, transparent: true, alphaTest: q.slow ? .02 : .4, depthTest: !(q.top || q.over) }), { sh: 0 }); e.renderOrder = q.top || q.over ? 9 : 4; e.visible = false; return e; });
  const eu = new THREE.Euler(-LAP.tilt, LAP.ry, 0, 'YXZ'), key0 = { v: '' }, tmp = new THREE.Vector3();
  const sc0 = 9.9 / 2048, sizeAt = (i, t) => { const a = [6.75, 5.75, 7.15][i], b = T.LEAP + .22 * i; let s = mix(sc0, .0036, ss(t, a, a + .5)); s = mix(s, .0031, ss(t, b, b + .8)); s = mix(s, .0036, ss(t, 36.0, 36.5)); return mix(s, sc0, ss(t, f.INN[i] - .5, f.INN[i])); };

  let clk = 0; const fx = { flat: 0, poke: [-9, -9, -9] };
  // 活动会议的视觉轨道独立于原作的买卖拉扯剧本。屏幕只显示实际 API 数据。
  // 角色 A=DeepSeek 美术贴纸，B=Codex 美术贴纸，C=Claude 美术贴纸；
  // 这是帮助辨认角色的造型而非供应商声明。
  const actorRoles = ACTOR_ROLES;
  const councilSeats = COUNCIL_SEATS.map(p=>p?V(p):null), skinCache=new Map(), castDiagnostics=[],cueMotion=[null,null,null];
  const skinPoints=(o,map)=>{const id=map.uuid;if(skinCache.has(id))return skinCache.get(id);const c=map.image,px=c.getContext('2d').getImageData(0,0,c.width,c.height).data,b=pg.BOX[o.i],points=[];for(let j=0;j<=40;j++)for(let i=0;i<=40;i++){const uu=i/40,vv=j/40,x=Math.min(c.width-1,Math.round(uu*(c.width-1))),y=Math.min(c.height-1,Math.round((1-vv)*(c.height-1)));if(px[(y*c.width+x)*4+3]>=128)points.push([b.x0+uu*o.w-b.cx,vv*o.h-pg.PAD,vv]);}skinCache.set(id,points);return points;};
  function paperWorld(o,U){const points=[];for(const [x,y,v] of skinPoints(o,U.map.value)){const bend=Math.max(v-.4,0)**2*U.uCurl.value;for(const z of [bend,bend-17])points.push(new THREE.Vector3(x,y,z).applyMatrix4(o.G.matrixWorld));}return points;}
  function safeSupport(o,U){o.G.updateMatrixWorld(true);const pts=paperWorld(o,U);let gap=Infinity;for(const p of pts)gap=Math.min(gap,p.y-supportAt(p.x,p.z));if(gap<.017)o.G.position.y+=.017-gap;o.G.updateMatrixWorld(true);return {preCorrection:gap,lift:Math.max(0,.017-gap),points:paperWorld(o,U)};}
  let introStart=null, introRun=null, cameraLast=null, cameraClock=null;
  const activeMeeting = () => !['idle','snapshot'].includes(councilPhase);
  const setCouncil = (snapshot, phase='idle') => {
    if(!council)return;
    const p=['idle','snapshot','A','B','C','lifecycle','validation','finished','error'].includes(phase)?phase:'idle';
    const key=JSON.stringify([p,snapshot?.mode,snapshot?.runId,snapshot?.revision,snapshot?.events,snapshot?.market,snapshot?.result]);
    if(key===councilKey)return;
    if(snapshot?.runId!==introRun||p==='idle'){introRun=snapshot?.runId??null;introStart=null;cameraLast=null;cameraClock=null;cueMotion.fill(null);}
    councilPhase=p;councilSnapshot=snapshot;councilKey=key;
    if(liveNow)snapshot=councilSnapshot={...(snapshot??{}),live:liveNow};
    councilLaptop(LG,snapshot,p,laptopActors);councilMonitor(MG,snapshot,p);counselRefreshPhone();
    ST.needsUpdate = MT.needsUpdate = PTX.needsUpdate = true;
    councilProps?.setData(snapshot?.runId||!liveNow?snapshot:null,p);
  };
  // Live quotes only repaint the two screens; the meeting, the book and the camera never wait for them.
  let liveNow=null,liveTurn=0;
  const setLive=l=>{liveNow=l;const s={...(councilSnapshot??{}),live:l};if(liveTurn++%2===0||councilPhase==='idle'){councilMonitor(MG,s,councilPhase);MT.needsUpdate=true;}else{councilPhone(PG,s,councilPhase);PTX.needsUpdate=true;}};
  // ── 持仓演出：哪一场、演了多久 ──
  const still=!!opt.reducedMotion,stage={seq:null,scene:null,at:null,kind:null,age:0,dim:0,cue:null};
  const lidFrom=new THREE.Matrix4(),noteP=new THREE.Vector3(),noteQ=new THREE.Quaternion(),one=new THREE.Vector3(1,1,1);
  const noteEnd={p:new THREE.Vector3(-1.0,.80,.55),q:new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI/2,.2,0,'YXZ'))};
  let lidK=-1,snowTick=-1,stageClk=null;
  function direct(view){
    const scene=sceneFor(view,councilPhase),seq=scene?`${councilSnapshot?.runId}/${view.latest.seq}`:null,dt=stageClk==null||clk<stageClk?0:Math.min(.2,clk-stageClk);stageClk=clk;
    if(seq!==stage.seq){stage.seq=seq;stage.scene=scene;stage.at=null;stage.kind=null;stage.age=0;}
    // 本子写完、笔放下，才轮到他们演。
    if(scene&&stage.at==null){const d=councilProps.debug();if(d.pageReady&&d.contentSeq===view.latest.seq&&(councilPhase!=='finished'||d.receiptReady))stage.at=clk;}
    if(stage.at!=null){stage.age=clk-stage.at;if(stage.age>.12)stage.kind=scene.kind;}
    const want=stage.kind==='guard'?1:scene?.kind==='snow'?.62:0;stage.dim=still?want:mix(stage.dim,want,1-Math.exp(-dt*5));
    // 雪花：八格一秒；关了动效就只画一张。
    if(scene?.kind==='snow'){const q=still?0:Math.floor(clk*8);if(q!==snowTick){snowTick=q;councilSnow(LG,2048,1280,q,'没有报价');councilSnow(PG,1170,2532,q+3);ST.needsUpdate=PTX.needsUpdate=true;}}else snowTick=-1;
    // 合上电脑，纸条飘下来。
    const closing=stage.kind==='close',k=closing?lidClose(stage.age,still):0,n=closing?noteFall(stage.age,still):0;
    if(k!==lidK||closing){lidK=k;lidG.matrix.copy(hingeM(k));lidG.matrixWorldNeedsUpdate=true;screens[0].matrix.copy(lidG.matrix).multiply(new THREE.Matrix4().makeTranslation(0,3.52,.03));screens[0].visible=k<.985;
      lidFrom.copy(hingeM(Math.min(k,.12))).multiply(new THREE.Matrix4().makeTranslation(...NOTE_AT));lidFrom.decompose(noteP,noteQ,tmp);
      if(n>0){noteP.lerp(noteEnd.p,n);noteP.y+=Math.sin(n*Math.PI)*.9;noteP.x+=Math.sin(n*Math.PI*3)*.55*(1-n);noteQ.slerp(noteEnd.q,ss(n,.1,.95));}
      noteG.matrix.compose(noteP,noteQ,one);noteG.matrixWorldNeedsUpdate=true;}
    stage.cue=stage.kind?{kind:stage.kind,age:stage.age}:scene?.kind==='snow'?{kind:'lost',age:0}:null;
    return k;
  }
  const hops=[0,1,2].map(()=>({key:'seat',from:null,at:-9,last:null}));
  // 换位置就是一跳：从上一处起跳，落到新的点上。
  function hopTo(i,role,seat){
    const h=hops[i],mark=stage.kind?markFor(stage.kind,role):null,key=mark?`${stage.kind}`:'seat';
    const to=mark?f.on(mark[0],mark[1],.015):seat;
    if(key!==h.key){h.key=key;h.from=(h.last??to).clone();h.at=clk+(mark?.[2]??0);}
    const k=still||!h.from?1:cl((clk-h.at)/.44),p=k>=1?to.clone():h.from.clone().lerp(to,ss(k,0,1));
    if(k<1)p.y+=4*k*(1-k)*Math.min(1.5,.3+h.from.distanceTo(to)*.28);h.last=p.clone();h.k=k;return p;
  }
  function councilWorld(t) {
    const q = Math.floor(t*12+1e-4)/12;
    const meeting = activeMeeting();
    if(meeting&&introStart===null)introStart=clk;
    const intro=meeting?cl((clk-introStart)/2.6):0;
    const day = councilPhase==='finished' ? ss(t,35.2,37.4) : 0;
    u.uFrame.value=Math.floor(clk*8)%3; u.uTime.value=Math.floor(clk*12)/12;
    u.uDay.value=day;u.uPool.value.w=1-.64*day;u.uScrP.value[0].w=9*(1-day*.7);u.uScrP.value[1].w=17*(1-day*.7);
    // 手机是离线资料与会议记录，不出现成交/委托闪动。
    PU.uOn.value=meeting?1:0; u.uScrP.value[2].w=meeting?8:0;u.uScrC.value[2].set(.62,.72,.95);
    light.uLit.value=mix(.96,1,day);u.uKey.value.forEach(k=>k.set(-1,0));
    councilProps?.update(clk,intro);const theView=visibleCouncil(councilSnapshot,councilPhase),shut=direct(theView);
    u.uPool.value.w*=1-.74*stage.dim;light.uLit.value*=1-.12*stage.dim;u.uScrP.value[0].w*=1-shut;
    councilAmbient?.update(clk,councilPhase,councilSnapshot);
    return {t,q,meeting,day,intro,view:theView};
  }
  function castCouncil(w) {
    // 在手机左右与上侧的三个位点讨论；未被调用的角色始终静坐候场。
    // 只对当前已实际接到事件且不是错误的角色应用口型切换、点头、轻跳。
    const meeting=w.meeting, f4=u.uFeet.value, phase=councilPhase;castDiagnostics.length=0;
    who.forEach((o,i)=>{
      const g=o.G,role=actorRoles[i],r=w.view.roleStates[role],
        introT=5.1+w.intro*7.3, onMove=w.intro<1,seat=i===1&&meeting?councilProps.writer().position:councilSeats[i],track=onMove?councilIntro(i,introT,tr[i],seat):null;
      g.visible=meeting&&(!onMove||introT>=f.PEEL[i][0]);const U=o.m.userData.u;
      if(!g.visible){f4[i].set(0,0,0,0);return;}
      const talking=!onMove&&phase===role&&r.active, acting=lifecycleActing(w.view,role,clk,{talking,onMove,reducedMotion:opt.reducedMotion})??archiveActing(w.view,role,clk,{talking,onMove,reducedMotion:opt.reducedMotion}), beatK=Math.sin(clk*6.1+i*1.7), nod=talking?Math.sin(clk*5.6+i)*(acting ? .035 : .075):Math.sin(clk*1.4+i)*.018;
      const act=stage.kind&&!onMove?beat(stage.kind,role,stage.age,clk,still):null;
      const pos=onMove?track.p:w.view.mode===LIFECYCLE_MODE?hopTo(i,role,seat):seat;if(onMove)hops[i].last=null,hops[i].key='seat',hops[i].from=null;
      g.position.copy(pos);
      if(act)g.position.y+=act.y;else if(acting)g.position.y+=acting.bob;else if(talking&&i!==1)g.position.y+=Math.max(0,Math.sin(clk*4.2))* .11;
      const baseYaw=Math.atan2(cam.position.x-pos.x,cam.position.z-pos.z)*.75,cue=onMove?{yaw:baseYaw,nod:0,kind:null,seq:null}:exchangeCue(w.view,role,clk,baseYaw,pos,councilSeats[i===0?2:0],councilProps.focus());
      const prior=cueMotion[i],delta=cue.yaw-baseYaw,step=prior&&clk>=prior.clock&&clk-prior.clock<1?1-Math.exp(-Math.max(.02,clk-prior.clock)*6):1,offset=prior?mix(prior.offset,delta,step):delta;cueMotion[i]={clock:clk,offset};const yaw=baseYaw+offset;
      const d=Math.hypot(cam.position.x-pos.x,cam.position.z-pos.z);
      const rx=-Math.min(.72,Math.atan2(cam.position.y-pos.y,d)*.52);
      g.rotation.set(rx+nod+cue.nod+(acting?.nod??0),yaw+(act?.yaw??0), act ? act.roll : acting&&!onMove ? acting.roll : talking ? .068*beatK : onMove&&track.air ? .16*Math.sin(introT*9+i):.015*Math.sin(clk+i));
      const k=(onMove?sizeAt(i,introT):.00315)*(talking?(acting?1.025:1.075):1), squash=act?act.squash:talking?1+(acting ? .01 : .03)*beatK:onMove?track.sq:1;
      g.scale.set(k/Math.sqrt(squash),k*squash,k);
      const refused=councilProps.impact()!=null||w.view.events.some(e=>e.status==='REJECTED'&&e.seq<w.view.latest?.seq);const face=act?.face??acting?.face??(talking?(Math.floor(clk*7)%3===1?5:0):r.error?3:refused&&i===0?3:r.done?4:0);
      U.map.value=stx(i,face,0);U.uPeel.value.set(0,0,1,.7);U.uBend.value=0;U.uCurl.value=65;
      if(onMove&&introT<f.PEEL[i][1]+.02){const k0=cl((introT-f.PEEL[i][0])/(f.PEEL[i][1]-f.PEEL[i][0])),far=(o.w+o.h*.7)*.62;g.rotation.copy(eu);U.uCurl.value=0;U.uBend.value=9*ss(k0,0,.15)*(1-ss(k0,.2,.4));U.uPeel.value.set(mix(far,-o.w*.05,ss(k0,.18,.85)),mix(34,60,ss(k0,.18,.85)),i===2?-1:1,.8);}

      const peel=onMove&&introT<f.PEEL[i][1]+.02;let evidence=null;if(!peel){evidence=safeSupport(o,U);const pts=evidence.points;castDiagnostics.push({role,face,mood:acting?.mood??null,action:cue.kind,eventSeq:cue.seq,yawOffset:offset,position:g.position.toArray(),surfaceGap:Math.min(...pts.map(p=>p.y-supportAt(p.x,p.z))),lift:evidence.lift,points:pts.map(p=>p.toArray())});}else castDiagnostics.push({role,action:'peel',position:g.position.toArray(),surfaceGap:null,points:[]});
      o.m.userData.side.forEach(q=>q.visible=true);
      U.uUnder.value.set(0,PH.h+.02,0,.40);U.uUnderC.value.set(.63,.76,.96);
      f4[i].set(pos.x,pos.z-.02,[.84,.62,.46][i],onMove&&pos.y>=PH.h&&pos.y<PH.h+1 ? .9 : 0);
    });
    // 橙色贴纸的双臂只是正常手势；完全停用撕裂/胶带动作，不强制任何拒绝剧情。
    const C0=who[1], cTalking=w.intro>=1&&phase==='C'&&w.view.roleStates.C.active;
    const swing=cTalking?Math.sin(clk*4.3)*.25:Math.sin(clk*1.7)*.03;
    aL.visible=aR.visible=C0.G.visible&&(w.intro>=1||5.1+w.intro*7.3>f.PEEL[1][1]+.02); aL.position.set(-150,185,-5);aR.position.set(150,185,-5);
    aL.rotation.set(0,0,-.35-swing);aR.rotation.set(0,0,.35-swing);
    aL.scale.set(-.65,.62,1);aR.scale.set(.65,.62,1);
    // 挡在前面：两条胳膊平平张开。
    const wideArms=stage.kind?beat(stage.kind,'C',stage.age,clk,still).arms:0;if(wideArms>0){const q=.05*Math.sin(clk*5);aL.rotation.z=mix(-.35,-.1+q,wideArms);aR.rotation.z=mix(.35,.1-q,wideArms);aL.scale.x=mix(-.65,-1.12,wideArms);aR.scale.x=mix(.65,1.12,wideArms);}
    // Actual original pen grip drives one existing paper arm in the actor's local frame.
    const penWork=councilProps.writer();if(w.intro>=1&&penWork?.grip&&C0.G.visible&&!stage.kind&&(hops[1].k??1)>.7){
      C0.G.updateMatrixWorld(true);const target=C0.G.worldToLocal(penWork.grip.clone()),arm=target.x<0?aL:aR;
      const from=arm.position.clone(),dir=target.clone().sub(from),dist=dir.length();
      if(dist>1){
        // Align the original orange hand to its real grip without rolling the paper over to its grey reverse.
        const x=dir.normalize(),front=new THREE.Vector3(0,0,1),z=front.addScaledVector(x,-front.dot(x));if(z.lengthSq()<.001){z.set(0,1,0).addScaledVector(x,-x.y);}z.normalize();
        const y=z.clone().cross(x).normalize();arm.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x,y,z));arm.scale.set(penWork.writing?Math.min(1.9,dist/185):dist/168,.66,1);
      }
    }
    for(const arm of [aL,aR]){arm.userData.u.uUnder.value.copy(C0.m.userData.u.uUnder.value);arm.userData.u.uUnderC.value.copy(C0.m.userData.u.uUnderC.value);}
    tp.visible=aF.visible=tS.visible=tF.visible=false;f4[3].set(0,0,0,0);RG.position.set(f.ROLL.x,.01,f.ROLL.z);RG.rotation.y=0;
    sc.updateMatrixWorld(true);
    mirrors.forEach(e=>{
      let visible=meeting&&w.intro<1&&e.visible&&e!==tF&&e!==tS&&e!==aF&&e!==tp;
      for(let q=e.parent;q&&visible;q=q.parent)visible=!!q.visible;
      const m=e.userData.mir;m.visible=visible;
      if(visible){m.matrix.multiplyMatrices(REF,e.matrixWorld);m.matrixWorld.copy(m.matrix);}
    });
  }
  function world(t) { // 跟镜头无关的状态
    if(council)return councilWorld(t);
    const q = Math.floor(t * 12 + 1e-4) / 12; u.uFrame.value = Math.floor(clk * 8) % 3; u.uTime.value = opt.rec ? q : Math.floor(clk * 12) / 12; const day = ss(t, T.DAWN, T.DAWN + 2.2); u.uDay.value = day; u.uPool.value.w = 1 - .9 * ss(t, T.DAWN + .4, T.DAWN + 1.8); const P = f.phoneAt(t);
    { // 行情一直在跳；网页停着不滑，它也照跳
      const ms = t >= T.OFF && t < T.DAWN + .8 ? (stopAt ??= opt.rec ? T.OFF : clk) : ((stopAt = null), opt.rec ? t : clk), wild = t < T.PHONE ? 1 : t < T.RIP ? 1.6 : 1, M = market(ms, wild), C0 = CLK.reduce((a, q) => t >= q[0] ? q : a), lb = f.BUY.filter(b => b <= t).length, key = [P.key, M.k, wild, C0[1], C0[2]].join(); if (P.on && key !== pk0) { pk0 = key; phone(PG, { ...PST[P.key], m: M, time: '03:' + C0[1], bat: C0[2], at: `03:${C0[1]}:${String(7 + lb * 17 % 50).padStart(2, '0')}` }); PTX.needsUpdate = true; }
      const mq = Math.floor(M.k / 2); if (mq !== mk0) { mk0 = mq; monitor(MG, M); MT.needsUpdate = true; } }
    PU.uOn.value = P.on; const pc = u.uScrC.value[2], pp = u.uScrP.value[2]; pp.w = P.on * (7 + 4 * Math.max(P.gr, P.rd)); pc.set(.55, .72, .85).lerp(tmp.set(.25, 1.05, .6), cl(P.gr)).lerp(tmp.set(1.1, .35, .42), cl(P.rd)); u.uScrP.value[0].w = 9 * (1 - day * .8); u.uScrP.value[1].w = 17 * (1 - day * .8); light.uLit.value = t > T.OFF && t < T.DAWN ? .75 : mix(.9, 1, day);
    // 屏幕上那一页
    const gone = [0, 1, 2].map(i => t >= f.PEEL[i][0] && t < f.INN[i] ? 1 : 0), life = [0, 1, 2].map(i => t < f.INN[i] ? 0 : 1 - ss(t, f.INN[i] + .55, f.INN[i] + 1.5)), ring = f.RINGS.map(([a, b], i) => gone[i] || t > 20 ? 0 : cl((q - a) / (b - a))), cur = Math.floor(t * 1.6) % 2; const kk = [gone, life.map(x => x.toFixed(2)), ring.map(x => x.toFixed(2)), cur, t > T.TAPE].join(); if (kk !== key0.v) { key0.v = kk; pg.screen({ gone, life, ring, tape: t > T.TAPE, cur }); ST.needsUpdate = true; }
    // 踩下去的键
    let n = 0; const K = u.uKey.value; K.forEach(v => v.set(-1, 0)); tr.forEach(w => w.s.forEach((s, j) => { if (!s.b.id || n > 5) return; const e = w.s[j + 1]?.t0 ?? 99; if (t > s.t1 - .02 && t < e + .15) K[n++].set(s.b.id, .11 * ss(t, s.t1 - .02, s.t1 + .03) * (1 - ss(t, e, e + .12))); }));
    return { t, q, P, gone, day }; }
  function cast(w) { // 小人：一秒十二格，朝着镜头站
    if(council){castCouncil(w);return;}
    const { q: t } = w, M = f.moods(t), torn = t >= T.RIP && t < 43, tx = f.tug(t);
    who.forEach((o, i) => { const g = o.G, a = tr[i].get(t), s = sizeAt(i, t), [p0, p1] = f.PEEL[i]; g.visible = !!w.gone[i]; if (!g.visible) return; const U = o.m.userData.u; if (!opt.rec && i < 2 && !M[i] && (clk + i * 1.7) % 4.3 < .13) M[i] = 1; const pk = clk - fx.poke[i]; if (pk < .7) M[i] = pk < .5 ? 3 : 1; U.map.value = stx(i, M[i], i === 1 && torn ? 1 : 0);
      o.m.userData.side.forEach(q => q.visible = true); g.position.copy(a.p); let yaw = Math.atan2(cam.position.x - a.p.x, cam.position.z - a.p.z) * .82, d = Math.hypot(cam.position.x - a.p.x, cam.position.z - a.p.z), rx = -Math.min(.75, Math.atan2(cam.position.y - a.p.y, d) * .52), rz = 0, fl = 1, sq = a.sq;
      U.uPeel.value.set(0, 0, 1, .7); U.uBend.value = 0; U.uCurl.value = 70 + (a.air ? 40 : 0);
      if (i === 0) { fl = a.vx < -.4 && t < 13 || t > 36.1 ? -1 : 1; if (t > 27 && t < 30.05) fl = t < 28.4 ? 1 : -1; if (t >= T.GRAB - .2 && t < T.RIP) fl = -1; }
      if (a.air) { const v = Math.sin(a.k * Math.PI); rz += (a.s.flop ? (i ? -1 : 1) * mix(.55, -.05, a.k) : a.s.big ? [.5, -.25, -.6][i] * v : a.s.fall ? (i ? -1 : 1) * 6.283 * a.k : (a.vx > 0 ? -1 : 1) * .22 * v); if (a.s.in) { rx = mix(rx, -LAP.tilt, a.k); yaw = mix(yaw, LAP.ry, a.k); } }
      else { rz += Math.sin(clk * 2.1 + i * 2) * .025; if (!opt.rec) sq *= 1 + .012 * Math.sin(clk * 3.4 + i); if (a.s.flop && a.since < .5) rz += (i ? -1 : 1) * -.05; }
      if (i === 2 && t > 26.95 && t < T.SNAP) { const k = Math.max(...f.TUGS.map(q => ss(t, q[0] - .12, q[0] + .1) * (1 - ss(t, q[0] + q[1], q[0] + q[1] + .16)))); rz = -.16 - .5 * k + Math.sin(t * 46) * .04 * k; sq *= 1 - .08 * k; }
      if (i === 2 && t > T.SNAP && t < T.SNAP + .45) rz = -.9 * (1 - ss(t, T.SNAP + .1, T.SNAP + .45));
      if (a.s.fall && !a.air) { rx = i ? -1.0 : -.9; rz += i ? -.35 : .3; if (t > T.SILENT + .3) { const h = ss(t, T.SILENT + .3, T.SILENT + .6); rx = mix(rx, -.2, h); rz *= 1 - h; } }
      if (t >= T.CALL && t < T.GRAB && !a.air) sq *= 1 + .03 * Math.sin(t * 40);
      if (t < p1 + .02 && t < 20) { // 还贴在屏幕上：扭一扭，从角上掀起来
        o.m.userData.side.forEach(q => q.visible = false); g.rotation.copy(eu); g.scale.setScalar(s); const e = cl((t - p0) / (p1 - p0)), far = (o.w + o.h * .7) * .62; U.uCurl.value = 0; U.uBend.value = 9 * ss(e, .0, .15) * (1 - ss(e, .2, .4)); const lift = ss(e, .18, .85); U.uPeel.value.set(mix(far, -o.w * .05, lift), mix(34, 60, lift), i === 2 ? -1 : 1, .8); if (e > .85) U.uPeel.value.x = mix(-o.w * .05, far, (e - .85) / .15); return; }
      if (t >= T.GRAB && t < T.RIP) { tmp.set(1, 0, 0).applyAxisAngle(up, PH.ry); g.position.addScaledVector(tmp, tx * .42); rz += -tx * (i === 1 ? .22 : .16); if (i !== 1) rz += (i ? -1 : 1) * (.18 + Math.abs(tx) * .1); }
      if (i === 1 && t > 33.8 && t < T.OFF + .5) { const h = ss(t, 33.8, 33.95) * (1 - ss(t, 34.0, T.OFF)); rz += -.25 * h + .32 * ss(t, 34.05, T.OFF) * (1 - ss(t, T.OFF + .15, T.OFF + .45)); }
      if (fx.flat > .001 && t > 8) { rx = mix(rx, -1.46, fx.flat); rz *= 1 - fx.flat; g.position.y += .05 * fx.flat; } if (pk < .55) { const e = 1 - (1 - pk / .55) ** 2; yaw += 6.2832 * e; g.position.y += .7 * Math.sin(Math.min(1, pk / .5) * Math.PI); }
      if (!a.s.fall) g.position.y += Math.abs(Math.sin(rz)) * [235, 140, 70][i] * s * (a.air ? 1 - Math.sin(a.k * Math.PI) : 1); g.rotation.set(rx, yaw, rz); const wd = 1 / Math.sqrt(Math.max(.4, sq)); g.scale.set(s * wd * fl, s * sq, s);
      const L = U.uUnder.value, on = w.P.on && a.p.y < 3 ? 1 : 0; L.set(0, a.p.y - (a.air ? .6 : .1), 0, on ? .35 + .9 * Math.max(w.P.gr, w.P.rd) : .001); U.uUnderC.value.set(.6, .75, .85).lerp(V([.18, .95, .52]), cl(w.P.gr)).lerp(V([1, .22, .32]), cl(w.P.rd)); });
    // 胳膊
    const c = who[1], vis = c.G.visible, sway = Math.sin(t * 9) * .12, busy = t > T.CALL && t < T.GRAB, a1 = tr[1].get(t); let l = .25 + sway * .3, rr = .25 - sway * .3, le = .62, re = .62; if (t < f.PEEL[1][1] + .02 && t < 20 || t > f.INN[1] - .08) { l = rr = 0; le = re = .50; } if (a1.air) l = rr = .7; if (busy) { l = .5 + sway * 3; rr = .5 - sway * 3; } if (t >= T.GRAB - .1 && t < T.RIP) { const far = (o) => tmp.copy(o.G.position).sub(c.G.position).length(); le = cl((far(who[0]) / .0031 - 210) / 190, .62, 2.4); re = cl((far(who[2]) / .0031 - 210) / 190, .62, 2.4); l = rr = -.02; } if (t > T.TAPE + .5 && t < 32.9) { l = .7 + Math.sin(t * 14) * .35; rr = .7 - Math.sin(t * 14) * .35; } if (t > 33.8 && t < T.OFF + .4) { l = 0; le = .9; }
    aL.visible = vis && (t < T.RIP || t >= T.TAPE - .02); aR.visible = vis && !(t < 20 && t > f.PEEL[1][0] + .2 && t < f.PEEL[1][1] - .06); if (t < 20 && t > f.PEEL[1][0] + .5 && t < f.PEEL[1][1] - .06) aL.visible = false; aL.position.set(-150, 185, -5); aR.position.set(150, 185, -5); aL.rotation.set(0, 0, -l); aR.rotation.set(0, 0, rr); aL.scale.set(-le, .62, 1); aR.scale.set(re, .62, 1);
    tp.visible = vis && t >= T.TAPE; tp.position.set(-172, 186, 9); tp.rotation.set(0, 0, -.42); tp.scale.setScalar(.95); for (const e of [aL, aR, tp]) { e.userData.u.uUnder.value.copy(c.m.userData.u.uUnder.value); e.userData.u.uUnderC.value.copy(c.m.userData.u.uUnderC.value); }
    // 掉下来的那条胳膊
    aF.visible = t >= T.RIP && t < T.TAPE - .02; if (aF.visible) { const s = .0031 * mix(1.15, .8, ss(t, T.SILENT - .3, 30)), A = f.on(330, 1480, .7), B = f.on(520, 1980, .05), h = cl((t - T.RIP) / 1.55), k = h; if (t < 29.95) { aF.position.copy(A).lerp(B, k); aF.position.y += 1.5 * 4 * k * (1 - k); aF.rotation.set(mix(0, -1.5, ss(k, .5, 1)), .1, mix(0, 9.6, k)); if (k >= 1) aF.position.y = B.y + Math.abs(Math.sin((t - T.RIP - 1.55) * 16)) * .22 * Math.exp(-(t - T.RIP - 1.55) * 6); aF.scale.set(s, s, s); }
      else { const h = ss(t, 30.0, 30.6); tmp.set(-150, 185, 8).applyMatrix4(c.G.matrixWorld); aF.position.copy(B).lerp(tmp, h); aF.position.y += Math.sin(h * Math.PI) * .6; aF.rotation.set(mix(-1.5, c.G.rotation.x, h), mix(.1, c.G.rotation.y, h), mix(9.6, 9.42478, h) + .0); aF.scale.set(s, s, s); } aF.userData.u.uUnder.value.set(0, 0, 0, .001); }
    // 胶带：头一直翘在卷上。Codex 拽着头走，卷跟着转，带子贴着卷面绕出来；砸断以后卷上留个茬，另一截两个人抬走
    const HW = f.ROLL.h / 2 - .01, tugK = Math.max(...f.TUGS.map(q => ss(t, q[0] - .1, q[0] + .05) * (1 - ss(t, q[0] + q[1], q[0] + q[1] + .2)))), len = f.pulled(t), rx0 = f.ROLL.x - .10 * tugK - .05 * len, rz0 = f.ROLL.z + .08 * tugK + .04 * len; RG.position.set(rx0, .01, rz0); RG.rotation.y = -len / f.ROLL.r + (t > T.SNAP ? .35 * Math.exp(-(t - T.SNAP) * 5) * Math.sin((t - T.SNAP) * 22) : 0);
    const sz = sizeAt(2, t), hand = (i, dx, dy) => new THREE.Vector3(dx * sizeAt(i, t), dy * sizeAt(i, t), 34 * sizeAt(i, t)).applyQuaternion(who[i].G.quaternion).add(who[i].G.position), grab = ss(t, 26.82, 27.0), free = t >= T.SNAP, S0 = new THREE.Vector3(4.95, HW + .03, 5.98);
    { // 卷上这截
      const tail = new THREE.Vector3(5.72, HW + .12, 5.42 + .04 * Math.sin(t * 3)), H = free ? S0.clone().lerp(tail, ss(t, T.SNAP, T.SNAP + .22)) : tail.clone().lerp(hand(2, 62, 78), grab), dx = H.x - rx0, dz = H.z - rz0, d = Math.hypot(dx, dz), be = Math.atan2(dz, dx) - Math.acos(Math.min(1, f.ROLL.r / d)), TP = [rx0 + Math.cos(be) * f.ROLL.r, rz0 + Math.sin(be) * f.ROLL.r], P = tS.geometry.attributes.position, n = P.count / 2, na = 14; const fl = free ? .10 * Math.exp(-(t - T.SNAP) * 4) : .015 * tugK; for (let i = 0; i < n; i++) { let x, y = HW + .01, z; if (i < na) { const a = be - 1.5 * (1 - i / (na - 1)); x = rx0 + Math.cos(a) * (f.ROLL.r + .012); z = rz0 + Math.sin(a) * (f.ROLL.r + .012); } else { const k = (i - na + 1) / (n - na), c = (1 - tugK) * .10 * Math.sin(k * 3.14); x = mix(TP[0], H.x, k) + c * .7; z = mix(TP[1], H.z, k) + c * .5; y = mix(HW + .01, H.y, k * k) + Math.sin(k * 12 + t * 60) * fl * Math.sin(k * 3.14); } y = Math.max(y, HW + .01); P.setXYZ(i, x, y + HW, z); P.setXYZ(i + n, x, y - HW, z); } P.needsUpdate = true; tS.userData.u.uUnder.value.set(0, 0, 0, .001); }
    tF.visible = free && t < T.TAPE; if (tF.visible) { const g = ss(t, T.SNAP + .34, T.SNAP + .56), hC = t > 30 ? hand(2, mix(62, -110, ss(t, 30, 30.2)), mix(78, 120, ss(t, 30, 30.2))) : hand(2, 62, 78), hW = hand(0, t > 30.1 ? 250 : 200, 110), rec = ss(t, T.SNAP, T.SNAP + .3), A = S0.clone().lerp(hC.clone().add(new THREE.Vector3(1.35, -.2, -1.0)), rec * .55); A.y = Math.max(A.y, HW + .02); A.lerp(hW, g); const B = hC, j = ss(t, T.TAPE - .3, T.TAPE - .02); if (j > 0) { const e = new THREE.Vector3(-172, 186, 26).applyMatrix4(c.G.matrixWorld), v = new THREE.Vector3(.19, .09, 0); A.lerp(e.clone().sub(v), j); B.lerp(e.clone().add(v), j); }
      const L = A.distanceTo(B), sag = .22 * g * Math.min(1, 1.6 / L) * (1 - j), wob = .20 * (1 - g) * Math.exp(-(t - T.SNAP) * 3); const pos = tF.geometry.attributes.position, n = pos.count / 2; for (let i = 0; i < n; i++) { const k = i / (n - 1), x = mix(A.x, B.x, k), z = mix(A.z, B.z, k) + Math.cos(k * 9 + t * 31) * wob * .6, hw = HW * mix(1, .62, j), Y = Math.max(mix(A.y, B.y, k) - sag * 4 * k * (1 - k) + Math.sin(k * 11 + t * 40) * wob * (1 - k * .7), hw + .02 + (z > 2.6 && x < 3.1 ? PH.h : 0)); pos.setXYZ(i, x, Y + hw, z + .02); pos.setXYZ(i + n, x, Y - hw, z - .02); } pos.needsUpdate = true; tF.userData.u.uUnder.value.set(0, 0, 0, .001); }
    // 玻璃上的影子和倒影
    const ca = Math.cos(PH.ry), sa = Math.sin(PH.ry), inP = (p) => { const dx = p.x - PH.x, dz = p.z - PH.z, x = dx * ca - dz * sa, z = dx * sa + dz * ca; return Math.abs(x) < PH.w * .62 && Math.abs(z) < PH.l * .54; }; const F4 = u.uFeet.value; who.forEach((o, i) => { const p = o.G.position, h = Math.max(0, p.y - PH.h - .02), on = o.G.visible && t > T.LEAP && inP(p) && t < 37; F4[i].set(p.x, p.z - .02, [.86, .62, .46][i] * (1 + h * .5), on ? Math.max(0, 1 - h / 1.6) : 0); }); { const p = aF.position, h = Math.max(0, p.y - PH.h - .05); F4[3].set(p.x + .12, p.z, .42 * (1 + h * .6), aF.visible && t < 30 && inP(p) ? Math.max(0, 1 - h / 1.4) : 0); }
    sc.updateMatrixWorld(); mirrors.forEach(e => { let v = e.visible && e !== tF && e !== tS && t > T.LEAP && t < 37; for (let q = e.parent; q; q = q.parent) v = v && q.visible; const m = e.userData.mir; m.visible = v; if (v) { m.matrix.multiplyMatrices(REF, e.matrixWorld); m.matrixWorld.copy(m.matrix); } }); }
  const words = (t) => SH.forEach((q, i) => { const e = sm[i], k = t - q.t; e.visible = k >= 0 && k < q.d; if (!e.visible) return; const p = Math.min(1, Math.floor(k * 24) / 24 / .13), o = 1 + 2.7 * (p - 1) ** 3 + 1.7 * (p - 1) ** 2, z = k > q.d - .08 ? .8 : 1, j = Math.floor(t * 12); e.position.copy(q.p); if (q.to) e.position.lerp(q.to, ss(k, .16, .42)); if (q.top) { e.position.copy(cam.position).add(tmp.set(0, .13, -1).applyQuaternion(cam.quaternion).multiplyScalar(6)); } e.quaternion.copy(cam.quaternion); e.rotateZ(q.rz + Math.sin(j * 2.4) * (q.slow ? .012 : .035)); if (q.slow) { e.position.y += k * .22 + Math.sin(j * 1.7) * .03; if (cam.aspect < .9) { cam.updateMatrixWorld(); tmp.copy(e.position).project(cam); if (Math.abs(tmp.x) > .7) { tmp.x = Math.sign(tmp.x) * (.74 + .06 * Math.sin(q.t * 40)); e.position.copy(tmp.unproject(cam)); } } const f = Math.min(1, k / .4) * Math.min(1, (q.d - k) / .3); e.scale.setScalar(Math.max(.01, q.k * (.7 + .3 * f))); e.material.opacity = f; return; } if (q.rush) { e.scale.setScalar(q.k * (.55 + Math.min(1, k / .10) * .6 + k * .5)); return; } e.scale.setScalar(Math.max(.01, q.k * o * z * (q.top ? .55 + .12 * k : 1))); });
  const shc = new THREE.PerspectiveCamera(100, 1, 1.5, 60); shc.position.copy(LAMP); shc.up.set(0, 0, -1); shc.lookAt(-4.0, 0, 2.2); shc.updateMatrixWorld(); shc.layers.set(1);
  const deps = []; sc.traverse(e => { if (e.userData.dep) deps.push(e); }); const shadow = () => { u.uShadowM.value.multiplyMatrices(shc.projectionMatrix, shc.matrixWorldInverse); u.uShadow.value = null; const sw = deps.map(e => { const m = e.material; e.material = e.userData.dep; return m; }); r.setRenderTarget(rt); r.clear(); r.render(sc, shc); r.setRenderTarget(null); deps.forEach((e, i) => e.material = sw[i]); u.uShadow.value = rt.depthTexture; };
  const RT = [], PS = new THREE.Scene(), PC = new THREE.Camera(), pU = { map: { value: null }, map2: { value: null }, uRes: u.uRes, uPx: u.uPx, uInk: u.uInk, uPaper: u.uPaper, uSplit: { value: 1 }, uTwo: { value: 0 }, uImp: { value: 0 }, uFast: { value: 0 }, uFr: { value: 0 }, uDark: { value: 0 }, uStop: { value: new THREE.Vector4() }, uSepia: { value: 0 }, uFoc: { value: new THREE.Vector4() } }; PS.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ vertexShader: S.postVS, fragmentShader: S.postFS, uniforms: pU, depthTest: false }))); PS.children[0].frustumCulled = false;
  let W = 0, H = 0; const size = (w, h) => { W = w; H = h; r.setPixelRatio(1); r.setSize(w, h, false); u.uRes.value.set(w, h); u.uPx.value = Math.max(.75, Math.min(w / 620, h / 860)); RT.forEach(x => x.dispose()); RT.length = 0; for (let i = 0; i < 2; i++) RT.push(new THREE.WebGLRenderTarget(w, h, { samples: opt.aa ?? 4 })); };
  const look = (c, shift = 0) => { cam.position.copy(c.p); { const a = W / H; cam.fov = a > 1 ? c.f * .92 : a < .78 ? 114.592 * Math.atan(Math.tan(c.f / 114.592) * mix(1, .8 / a, .80)) : c.f; } cam.aspect = W / H; if (shift) cam.setViewOffset(W, H, shift * W, 0, W, H); else cam.clearViewOffset(); cam.updateProjectionMatrix(); cam.lookAt(c.l); if (c.i === 16 && W / H < .78) cam.rotateY(-.03); cam.updateMatrixWorld(); };
  let shadowClock=-Infinity,shadowPhase='';
  const pass = (c, shift, w, k) => { look(c, shift); cast(w); if(!council){sc.updateMatrixWorld(); cast(w); words(w.t); if(!k)shadow();}else if(!k&&(councilPhase!==shadowPhase||clk-shadowClock>(w.meeting&&w.intro<1?.13:.23)||clk<shadowClock)){shadow();shadowClock=clk;shadowPhase=councilPhase;} r.setRenderTarget(RT[k]); r.setClearColor(0x1B1220, 1); r.clear(); r.render(sc, cam); r.setRenderTarget(null); };
  function drawCouncil(t,c0,o) {
    clk=c0;if(o)Object.assign(fx,o);
    const w=councilWorld(t);
    // 原作开场的角色解贴、键盘跑步和跃上手机，用于一次自然开会转场。
    // 三角色位只是视觉候场；只有真实角色事件会开始说话。
    const cameraT=w.meeting
      ? w.intro<1?5.2+7.4*ss(w.intro,0,1):t>=35.2&&councilPhase==='finished'?Math.min(37.2,t):12.2+.95*ss(t,11,23)
      : councilPhase==='snapshot'?4.1+1.1*ss(t,0,10):Math.min(3.4,Math.max(0,t));
    const desired=f.camAt(liveNow&&councilPhase==='idle'?0:cameraT);
    const wide=W/H>.90,focus=councilProps.focus();
    // Night watch: while nobody is meeting, the camera sits where the big screen can be read.
    if(liveNow&&councilPhase==='idle'){if(wide){desired.p.x+=2.8;desired.l.x+=3.1;desired.l.y+=2.5;desired.f-=6.5;}else{desired.f-=9;desired.l.y+=.7;desired.p.x+=8.2;desired.l.x+=10.8;desired.l.y+=1.9;desired.p.z+=2.4;}}
    if(councilPhase==='snapshot'&&w.view.latest){
      // Snapshot remains on the original screens; the book is still the unopened notes.
      desired.p.copy(focus).add(new THREE.Vector3(wide?7:3.8,wide?10.5:10.3,wide?12:11));desired.l.copy(focus).add(new THREE.Vector3(wide?1.6:1.1,1.3,-2.4));desired.f=wide?44:39;desired.F=[.5,.48,.55,1];
    }else if(w.meeting&&w.intro>=1){
      const e=w.view.latest,resultShot=w.view.mode!==LIFECYCLE_MODE&&e&&(!e.phase.endsWith('_start'))&&councilPhase!=='idle';
      if(resultShot){
        // Same physical book, overhead like a reader. First show the pencil and its writer, then settle.
        const done=councilPhase==='finished'&&w.view.result, detail=done?ss(t,35.3,39):1;
        // Each speaker gets a different seat in the room; the four gates are read from close above.
        const shot=councilPhase==='B'?[[5.6,9.6,8.9],[1.5,.2,.1],41]:councilPhase==='C'?[[.6,9.4,8.2],[.15,.1,.35],40]:councilPhase==='validation'?[[1.5,9.6,5.6],[.35,0,.25],40]:[[3.7,11.8,8.1],[.8,0,.15],42];
        const p=focus.clone().add(wide?new THREE.Vector3(...shot[0]):new THREE.Vector3(1.15,11.0,5.8));
        const l=focus.clone().add(wide?new THREE.Vector3(...shot[1]):new THREE.Vector3(.25,0,.56));
        desired.p.copy(p);desired.l.copy(l);if(done&&wide){desired.l.z+=.63;desired.l.x+=.15;}desired.f=wide?shot[2]:(done?34:34.5);
        if(councilPhase==='validation'){const low=cl((Number(e.layer)-1)/3);desired.l.z+=.95*low;desired.p.z+=.55*low;desired.l.x+=.25*low;if(Number(e.layer)===4){desired.f+=wide?5:1.5;desired.l.z+=.35;}}
        const im=councilProps.impact();if(im!=null)desired.f-=(wide?4:3)*(1-ss(im,.9,1.6));desired.F=[.49,.49,.54,1];
        if(councilProps.writer()?.turning){
          // Show the entire hinged leaf, including its high crest and the grounded original pen.
          desired.p.copy(focus).add(new THREE.Vector3(wide?3.5:1.7,wide?15.5:15.5,wide?12.4:11.4));
          desired.l.copy(focus).add(new THREE.Vector3(wide?-1.45:-.75,1.15,-.1));desired.f=wide?46:43;
        }

      }else{
        // A complete group, original open-book spread, original phone and warm desk.
        desired.p.copy(focus).add(new THREE.Vector3(wide?5.1:3.8,wide?12.0:12.8,wide?12.0:12.4));
        desired.l.copy(focus).add(new THREE.Vector3(wide?1.5:1.7,.6,-.5));desired.f=wide?44:44;desired.F=[.5,.49,.60,1];
      }
    }
    if(w.view.mode===LIFECYCLE_MODE&&w.meeting&&w.intro>=1){
      const s=stage.kind?SHOTS[stage.kind][wide?0:1]:null;
      if(s){desired.p.set(...s[0]);desired.l.set(...s[1]);desired.f=s[2];desired.F=[.5,.55,.60,1];
        if(!still&&stage.kind==='guard')desired.p.z-=.5*ss(stage.age,.9,3);}
      else{ // 平时坐近一点看本子，小橙块写字也在画面里
        desired.p.copy(focus).add(wide?new THREE.Vector3(3.4,11.2,8.8):new THREE.Vector3(1.0,11.4,7.4));
        desired.l.copy(focus).add(wide?new THREE.Vector3(1.5,.1,.75):new THREE.Vector3(.35,0,.9));desired.f=wide?42:36;desired.F=[.5,.5,.56,1];}
    }
    let c=desired;
    if(cameraLast&&cameraClock!=null&&clk>=cameraClock&&clk-cameraClock<1){
      const alpha=1-Math.exp(-Math.min(.12,Math.max(.016,clk-cameraClock))*7);
      c={...desired,p:cameraLast.p.clone().lerp(desired.p,alpha),l:cameraLast.l.clone().lerp(desired.l,alpha),f:mix(cameraLast.f,desired.f,alpha)};
    }
    cameraLast=c;cameraClock=clk;
    // The cross hits the paper: a short shake and two printed-impact frames. Nothing else in the film does this.
    const im=councilProps.impact();
    if(im!=null&&im<.42){const a=.16*(1-im/.42)**2,s=Math.floor(im*24);c={...c,p:c.p.clone().add(new THREE.Vector3(a*[1,-1,.7,-.6,.4,-.3][s%6],0,a*[-.8,1,-.7,.5,-.4,.2][s%6])),l:c.l.clone().add(new THREE.Vector3(a*[.8,-.9,.5,-.5,.3,-.2][s%6],0,0))};}
    pass(c,0,w,0);
    pU.map.value=RT[0].texture;pU.map2.value=RT[0].texture;
    pU.uTwo.value=0;pU.uImp.value=im==null?0:im<.085?1:im<.17?2:0;pU.uFast.value=0;pU.uStop.value.set(0,0,0,0);pU.uSepia.value=0;
    pU.uFoc.value.set(...c.F);pU.uFr.value=Math.floor(clk*12)%7;pU.uDark.value=0;
    r.render(PS,PC);
  }
  const penEyeClearance=()=>{
    if(!council||!who[1].G.visible||!W||!H)return null;
    const project=(v,m)=>{const p=v.applyMatrix4(m).project(cam);return new THREE.Vector2((p.x+1)*W*.5,(1-p.y)*H*.5);};
    const mat=councilProps.pen.matrixWorld,A=project(new THREE.Vector3(0,0,-2),mat),B=project(new THREE.Vector3(0,0,2.3),mat),delta=B.clone().sub(A);
    const radius=project(new THREE.Vector3(.17,0,0),mat).distanceTo(project(new THREE.Vector3(0,0,0),mat));
    let gap=Infinity;for(const x of [-70,66]){const eye=project(new THREE.Vector3(x,222,12),who[1].G.matrixWorld),u=Math.max(0,Math.min(1,eye.clone().sub(A).dot(delta)/Math.max(.001,delta.lengthSq())));gap=Math.min(gap,eye.distanceTo(A.clone().addScaledVector(delta,u))-radius);}
    return gap;
  };
  const getActorAnchors = () => {
    const result={};
    for(let i=0;i<3;i++){
      const o=who[i],p=new THREE.Vector3(0, Math.max(40,o.h-52),0).applyMatrix4(o.G.matrixWorld).project(cam);
      result[actorRoles[i]]={x:(p.x+1)/2,y:(1-p.y)/2,visible:o.G.visible&&Math.abs(p.x)<1.10&&Math.abs(p.y)<1.10&&p.z>=-1&&p.z<=1};
    }
    return result;
  };
  const draw = (t, c0 = t, o) => { if(council){drawCouncil(t,c0,o);return;} clk = c0; if (o) Object.assign(fx, o); const w = world(t), two = t >= T.FAST && t < T.GRAB - .45, c = f.camAt(t); pass(c, two ? .235 : 0, w, 0); if (two) pass(f.camAt(t, 1), -.235, w, 1); pU.map.value = RT[0].texture; pU.map2.value = RT[1].texture; pU.uTwo.value = two ? Math.min(1, (t - T.FAST) / .12) : 0; const im = t - T.RIP; pU.uImp.value = im >= 0 && im < .085 ? 1 : im >= .085 && im < .17 ? 2 : im >= .17 && im < .25 ? 1 : 0; pU.uFast.value = Math.max(im >= 0 ? 1 - ss(im, .2, .7) : 0, t > T.LEAP && t < T.LEAP + 1.2 ? .8 * ss(t, T.LEAP, T.LEAP + .15) * (1 - ss(t, T.LEAP + .7, T.LEAP + 1.2)) : 0, two ? .35 * ss(t, 20.4, 21.3) : 0); { const k = t - T.OFF; tmp.set(PH.w / 2, .2, -.9).applyMatrix4(pm).project(cam); const R = k < 0 || k > 1.05 ? 0 : k < .5 ? 2.3 * (1 - (1 - k / .5) ** 3) : 2.3 * (1 - ((k - .5) / .55) ** 2); pU.uStop.value.set(tmp.x * .5 + .5, tmp.y * .5 + .5, R, ss(t, T.OFF + .3, T.OFF + .5) * (1 - ss(t, T.DAWN + .5, T.DAWN + 2.0))); pU.uSepia.value = 0; } pU.uFr.value = Math.floor(t * 12) % 7; pU.uFoc.value.set(...c.F); pU.uDark.value = opt.rec ? 1 - ss(t, 0, .7) + ss(t, T.END - .7, T.END - .05) : 0; r.render(PS, PC); };
  const ray = new THREE.Raycaster(), hit = (x, y) => { ray.setFromCamera(new THREE.Vector2(x, y), cam); const h = ray.intersectObjects(who.filter(o => o.G.visible).map(o => o.m), false)[0]; return h ? who.findIndex(o => o.m === h.object) : -1; };
  return { draw, size, hit, setCouncil, setLive, getActorAnchors, ...(council?{getPropAnchors:()=>councilProps.anchors(cam)}:{}), r, T, CUES: council?{T,BUY:[],CANCEL:[],L:[],RINGS:[],PEEL:[],TUGS:[]}:{T,BUY:f.BUY,CANCEL:f.CANCEL,L:f.landings,RINGS:f.RINGS,PEEL:f.PEEL,TUGS:f.TUGS}, dbg: { u, cam, sc, who, ...(council?{props:()=>({...councilProps.debug(),stage:stage.cue,projectedEyePenGapPx:penEyeClearance()}),ambient:()=>councilAmbient.debug(),collision:()=>castDiagnostics}:{} ) } };
}
