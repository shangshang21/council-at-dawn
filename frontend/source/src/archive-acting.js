// New faces remain bound to revealed archival emotion metadata. No provider impersonation.
export const ARCHIVE_FACES=Object.freeze({attentive:7,calm:7,skeptical:8,doubtful:8,tense:9,uneasy:9,eager:10,relieved:11,disappointed:12,surprised:13,satisfied:14,thoughtful:15,blinking:16,apologetic:17,startled:18,speaking:19});
export const ACTOR_ROLES=Object.freeze(['A','C','B']); // original sticker indexes: whale, crab, six-petal
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
export function archiveActing(view,role,clock,{talking=false,onMove=false,reducedMotion=false}={}){
 if(view?.mode!=='ARCHIVE_RECORD')return null;
 const e=view.roleStates?.[role]?.last, mood=e?.emotion??'attentive', base=ARCHIVE_FACES[mood]??7;
 if(onMove||reducedMotion)return {face:base,yaw:0,nod:0,roll:0,bob:0,mood};
 const active=view.latest?.role===role&&talking, phase=(clock+(role.charCodeAt(0)-65)*.31)%4;
 const blink=phase<.08&&base!==18;
 const face=blink?16:active&&Math.floor(clock*6)%4===1?19:base;
 const tension=['tense','uneasy','startled','surprised'].includes(mood), soft=['relieved','satisfied','eager'].includes(mood), subdued=['disappointed','apologetic','thoughtful','doubtful','skeptical'].includes(mood);
 const wave=Math.sin(clock*(tension?7:soft?3.7:2)+role.charCodeAt(0));
 // Modest posture offsets only. Feet are still constrained by original support solver.
 return {face,mood,yaw:0,nod:clamp(subdued?.026+.018*wave:soft?-.02+.014*wave:tension?.012*wave:0,-.05,.05),
  roll:clamp(tension?.017*wave:soft?.012*wave:subdued?-.02+.006*wave:0,-.035,.035),bob:role!=='C'&&soft&&active?.024*Math.max(0,wave):0};
}
