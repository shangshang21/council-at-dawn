// The event records keep the engine's own codes. This file is only how the comic says them out loud.
// Every sentence restates one recorded event; numbers come from the event itself.
const n=v=>v==null||v===''||!Number.isFinite(Number(v))?'—':Number(v).toLocaleString('en-US',{maximumFractionDigits:2});
const BY={
 SYNTHETIC_SNAPSHOT:e=>'先把行情摊到桌上。现在 '+n(e.market?.price)+'。',
 A_MARKET_HOLD:()=>'看不出明显的机会，先不动。',
 A_MARKET_CANDIDATE:()=>'这笔看着能买。先帮我算算风险。',
 B_RISK_REJECT:e=>e.configuredLimit!=null?'最多许亏 '+n(e.configuredLimit)+'，这笔要亏 '+n(e.calculatedValue)+'。不行。':'亏过头了。不行。',
 DEEPSEEK_TIMEOUT:()=>'等了半天，复核的没回话。',
 C_FINAL_OPEN:()=>'我还是想买。那就过四道关。',
 SCHEMA_VALID:()=>'单子写全了。',
 STATE_ACTION_VALID:()=>'仓位对得上。',
 RISK_REVIEW_REJECTED:()=>'风险没过。',
 PREFLIGHT_READY:()=>'最后一眼，没落东西。'
};
const START={A:'我先看看。',B:'等等，我算一遍。',C:'都说完了？那我来写。'};
export const BUBBLE={A_MARKET_HOLD:'先不动。',A_MARKET_CANDIDATE:'这笔能买！',B_RISK_REJECT:'不行，亏过头了。',C_FINAL_OPEN:'我还是想买。',DEEPSEEK_TIMEOUT:'……'};
export const GATES=['单子写全了吗','仓位对得上吗','风险过得去吗','再看最后一眼'];
export const VERDICT={REJECTED:'没买。',HOLD:'先不动。',ACCEPTED:'过了。',STOPPED:'会议中止。'};
export const WHY={RISK_REVIEW_REJECTED:'亏过头的单子，谁想买都不行。',FIXED_HOLD_OBSERVATION:'看不清的时候，不动也是决定。','B_FAILED:DEEPSEEK_TIMEOUT':'没人复核，就不买。'};
export function say(e,result=null){
 if(!e)return '';
 if(e.say)return e.say;
 if(e.phase?.endsWith('_start'))return START[e.role]??'等一下。';
 if(e.phase==='finished'){const o=result?.outcome??e.code;return (VERDICT[o]??'散会。')+(result?.balance!=null?'一单没下，'+n(result.balance)+' 还是 '+n(result.balance)+'。':'一单没下。');}
 return BY[e.code]?.(e)??e.text??'';
}
export const bubble=e=>e?e.bubble??(e.phase?.endsWith('_start')?START[e.role]:BUBBLE[e.code])??say(e):'';
