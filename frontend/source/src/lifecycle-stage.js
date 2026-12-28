// 持仓演出的四场重头戏。只管镜头、灯和站位；数字、判断和结算都不在这里。
// 每一场都等本子写完才开演：先看见数，再看见人。
import { LIFECYCLE_MODE } from './lifecycle.js';
export const SCENES=Object.freeze({
  floating_big_gain:{kind:'joy',hold:2000},
  floating_big_loss:{kind:'guard',hold:2800},
  stale:{kind:'snow',hold:3000},
  finished:{kind:'close',hold:6200}
});
const LINES=Object.freeze({
  pending:'单子递出去了，还没人接。',filled:'成交了。先记一笔，别急着高兴。',
  floating_gain:'涨了一点，还在桌上，没进口袋。',floating_big_gain:'别跳了，还没落袋呢。',
  floating_loss:'跌了一点。先看着。',floating_big_loss:'别怕，站我后面。这还没结账。',
  flat:'绕一圈，回到原地。',stale:'报价断了。旧数字，一个都不算。',recovered:'信号回来了，重新看数。',
  close_pending:'说好了，收。等对面点头。',
  realized_gain:'落袋了。不多，是真的。',realized_big_gain:'落袋了。这回可以跳了。',
  realized_loss:'亏了一点，认了，记在本子上。',realized_big_loss:'亏了。写清楚，别赖给运气。',realized_flat:'不赚不亏，白熬一夜。',
  canceled:'单子撤了，什么也没发生。'
});
export const CLOSING_LINE='散会。先睡五分钟。';
export const stageLine=state=>LINES[state?.status]??state?.note??'';
export function sceneFor(view,phase){
  if(view?.mode!==LIFECYCLE_MODE)return null;
  if(phase==='finished')return SCENES.finished;
  return phase==='lifecycle'?SCENES[view.latest?.lifecycle?.status]??null:null;
}
// 手机屏幕上的站位（屏幕像素），delay 是第几秒起跳。
const MARKS={
  joy:{A:[600,2230,.05],B:[1010,1640,null],C:[190,1840,.18]},
  guard:{A:[1120,1250,.05],B:[930,1560,null],C:[430,2130,.32]},
  snow:{A:[600,2230,.05],B:[1010,1640,null],C:[190,1800,.15]},
  close:{A:[620,2250,.10],B:[1010,1660,null],C:[190,1860,.30]}
};
export const markFor=(kind,role)=>MARKS[kind]?.[role]??null;
const ease=(x,a,b)=>{const k=Math.max(0,Math.min(1,(x-a)/(b-a)));return k*k*(3-2*k);};
// 角色在这一场里的小动作。age 从开演算起。
export function beat(kind,role,age,clock,still=false){
  const i='ABC'.indexOf(role),o={y:0,roll:0,yaw:0,squash:1,face:null,arms:0};
  if(still)return kind==='close'?{...o,face:16}:kind==='guard'&&role==='C'?{...o,arms:1}:o;
  if(kind==='joy'&&role==='A'&&age>.5){const h=Math.abs(Math.sin((age-.5)*6.4));o.y=.5*h;o.squash=.93+.12*h;o.roll=.07*Math.sin((age-.5)*6.4);}
  if(kind==='guard'){
    if(role==='A')o.roll=.022*Math.sin(clock*31);
    if(role==='B'){o.roll=.028*Math.sin(clock*26);o.yaw=-.1;}
    if(role==='C'){o.arms=ease(age,.62,.86);o.squash=1+.05*Math.sin(Math.min(1,Math.max(0,age-.72)/.3)*Math.PI);}
  }
  if(kind==='snow'){
    // 先各看各的，再一起回头看你。
    const back=ease(age,1.25+i*.09,1.5+i*.09),side=[-.5,.55,-.45][i]*Math.sin(Math.min(1,age/.5)*Math.PI/2);
    o.yaw=side*(1-back);if(age>1.7&&(age+i*.13)%1.5<.1)o.face=16;
  }
  if(kind==='close'&&age>2.5+i*.35){o.face=16;o.squash=1+.022*Math.sin(clock*1.9+i);o.roll=[-.05,.05,.03][i]*ease(age,2.5+i*.35,3.6+i*.35);}
  return o;
}
export const lidClose=(age,still)=>still?1:Math.max(0,Math.min(1,(age-.45)/.85))**2;
export const noteFall=(age,still)=>still?1:ease(age,.95,2.35);
export const SHOTS=Object.freeze({ // [机位, 看哪, 视角]，宽屏 / 竖屏
  joy:[[[.3,2.7,14.3],[1.0,1.15,8.2],33],[[.5,3.4,16.0],[1.0,1.0,8.3],35]],
  guard:[[[.4,2.1,14.2],[1.2,1.1,7.8],34],[[.6,2.9,15.8],[1.12,1.0,8.1],38]],
  snow:[[[.2,3.1,16.2],[.1,1.55,4.6],38],[[.5,3.8,16.6],[.6,1.5,5.6],37]],
  close:[[[.5,7.8,15.2],[.45,.2,4.3],40],[[.2,10.4,17.0],[.35,.2,4.7],41]]
});
