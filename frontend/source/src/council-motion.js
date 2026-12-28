// Council-only staging. World units match the original desk; no original film track is modified.
import * as THREE from 'three';
import { LAP,PH,lapM,phM } from './desk.js';
import { ss,cl,on } from './film.js';
export const COUNCIL_SEATS=[on(620,2350,.015).toArray(),null,on(990,1580,.015).toArray()];
const lapInv=lapM().invert(),phoneInv=phM().invert();
const bookInv=new THREE.Matrix4().makeRotationY(.2).setPosition(-6.6,0,8).invert(),tmp=new THREE.Vector3();
const H=t=>.16+.42*Math.sin(Math.min(1,t*1.25)*2.4)*(1-t*.45);
const rect=(x,z,w,d,r=0)=>{const a=Math.max(0,Math.abs(x)-w/2+r),b=Math.max(0,Math.abs(z)-d/2+r);return a*a+b*b<=r*r&&Math.abs(x)<=w/2&&Math.abs(z)<=d/2;};
// Surface under an opaque paper skin point. White outline is real geometry; feet never sink into it.
export function supportAt(x,z){
  let h=0;
  tmp.set(x,0,z).applyMatrix4(lapInv);if(rect(tmp.x,tmp.z,LAP.w,LAP.d,.5)) h=Math.max(h,tmp.z<-.0&&tmp.z> -3.05&&Math.abs(tmp.x)<4.8?LAP.h+.11:LAP.h+.02);
  tmp.set(x,0,z).applyMatrix4(phoneInv);if(rect(tmp.x,tmp.z,PH.w,PH.l,.62))h=Math.max(h,PH.h+.022);
  tmp.set(x,0,z).applyMatrix4(bookInv);if(Math.abs(tmp.x)<=5.2&&Math.abs(tmp.z)<=3.6)h=Math.max(h,Math.abs(tmp.x)<=5&&Math.abs(tmp.z)<=3.4?H(Math.abs(tmp.x)/5)+.046:.12);
  // Coffee's cylindrical silhouette, tape, and small loose note, original positions.
  if(Math.hypot(x-5.6,z-.6)<1.36)h=Math.max(h,2.61);
  if(Math.hypot(x-5.7,z-3.95)<1)h=Math.max(h,.38);
  if(Math.abs(x+1.8)<1&&Math.abs(z-6)<1)h=Math.max(h,.25);
  return h;
}
// No late interpolation through the phone. C leaves the keyboard first; A/B follow in separated lanes.
const DEPART=[10.72,10.02,10.30],ARRIVE=[12.40,11.40,12.40],CREST=[2.45,3.50,2.15];
export function councilIntro(i,t,track,seat){
  if(t<10.02)return track.get(t);
  const start=track.get(10.02),k=cl((t-DEPART[i])/(ARRIVE[i]-DEPART[i])),e=ss(k,0,1),p=start.p.clone().lerp(seat,e);
  p.y+=4*k*(1-k)*CREST[i];
  return {...start,p,k,sq:1+.08*Math.sin(Math.PI*k),air:k>0&&k<1};
}
const clampAngle=v=>Math.atan2(Math.sin(v),Math.cos(v));
// Real revealed event cues only. No artificial B reply, particularly on A-only HOLD.
export function exchangeCue(view,role,clock,baseYaw,position,peer,book){
  if(!['A','B'].includes(role))return {yaw:baseYaw,nod:0,kind:null,seq:null};
  const a=view.roleStates.A.last,b=view.roleStates.B.last,latest=view.latest;
  if(view.mode==='ARCHIVE_RECORD'){
    if(!latest||!['question','response'].includes(latest.turnType)||![latest.role,latest.target].includes(role))return {yaw:baseYaw,nod:0,kind:null,seq:null};
    const desired=Math.atan2(peer.x-position.x,peer.z-position.z),delta=cl(clampAngle(desired-baseYaw),-.18,.18);
    return {yaw:baseYaw+delta,nod:Math.sin(clock*2.8+(role==='B'?1.25:0))*.017,kind:latest.role===role?latest.turnType:'listens',seq:latest.seq};
  }
  let target=null,kind=null,seq=null;
  if(a?.phase==='A_result'&&a.code==='A_MARKET_CANDIDATE'&&latest?.seq===a.seq&&role==='A'){target=peer;kind='A-shows';seq=a.seq;}
  if(b?.phase==='B_start'&&latest?.seq===b.seq){target=peer;kind=role==='B'?'B-acknowledges':'A-listens';seq=b.seq;}
  if(b?.phase==='B_result'&&latest?.seq===b.seq){target=book;kind='read-notebook';seq=b.seq;}
  if(!target)return {yaw:baseYaw,nod:0,kind:null,seq:null};
  const a0=Math.atan2(target.x-position.x,target.z-position.z),d=cl(clampAngle(a0-baseYaw),-.48,.48);
  return {yaw:baseYaw+d,nod:Math.sin(clock*2.8+(role==='B'?1.25:0))*.04,kind,seq};
}
