// Renderable text runs share one metric space with the physical notebook nib.
// This is a directional glyph reveal, not a claim of Chinese stroke-order calligraphy.
const clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x));
const smooth=x=>{x=clamp(x);return x*x*(3-2*x);};
// A drawn mark (tick, cross) is a polyline: the nib runs along it, the ink follows the nib.
export function alongPath(path,f){
 let L=0;const seg=[];for(let i=1;i<path.length;i++){const d=Math.hypot(path[i][0]-path[i-1][0],path[i][1]-path[i-1][1]);seg.push(d);L+=d;}
 let d=clamp(f)*L;for(let i=0;i<seg.length;i++){if(d<=seg[i]||i===seg.length-1){const k=seg[i]?clamp(d/seg[i]):1;return [path[i][0]+(path[i+1][0]-path[i][0])*k,path[i][1]+(path[i+1][1]-path[i][1])*k,i];}d-=seg[i];}
 return [...path[0],0];
}
export function planInk(runs,{width=960,height=1280,worldW=5,worldD=6.8,maxSeconds=6.4}={}){
 const at=(x,y)=>({x:x/width*worldW,z:(y/height-.5)*worldD});
 const rows=runs.filter(r=>r.text&&r.width>0).map((r,i)=>r.path?{...r,i,from:at(...r.path[0]),to:at(...r.path.at(-1))}:{...r,i,from:at(r.x,r.y),to:at(r.x+r.width,r.y)});
 const steps=[];let totalChars=0,totalWidth=0;
 for(let i=0;i<rows.length;i++){const r=rows[i];r.charStart=totalChars;r.widthStart=totalWidth;totalChars+=r.chars.length;totalWidth+=r.width;
   if(i){const p=rows[i-1].to,q=r.from,dist=Math.hypot(p.x-q.x,p.z-q.z);steps.push({kind:'travel',i:i-1,next:i,from:p,to:q,seconds:clamp(.20+dist*.105,.23,.58)+(r.wait??0)});}
   steps.push({kind:'write',i,from:r.from,to:r.to,seconds:r.seconds??Math.max(.25,r.width/470)});
 }
 let d=steps.reduce((a,b)=>a+b.seconds,0);const gain=d>maxSeconds?maxSeconds/d:1;let cursor=0;
 for(const st of steps){st.seconds*=gain;st.start=cursor;cursor+=st.seconds;st.end=cursor;}
 return {kx:worldW/width,kz:worldD/height,rows,steps,duration:Math.max(.25,cursor),totalChars,totalWidth,first:rows[0]?.from??{x:.65,z:-1.8},last:rows.at(-1)?.to??{x:.65,z:-1.8}};
}
export function inkAt(plan,sec){
 const {rows,steps,duration,totalChars,totalWidth,first,last}=plan;
 if(!steps.length)return {line:-1,fraction:0,done:0,inkCount:0,inkProgress:1,contact:false,x:first.x,z:first.z,lift:0,writing:false,index:0,total:0};
 if(sec>=duration)return {line:rows.length-1,fraction:1,done:rows.length,inkCount:totalChars,inkProgress:1,contact:false,x:last.x,z:last.z,lift:0,writing:false,index:rows.at(-1).chars.length,total:rows.at(-1).chars.length};
 const t=clamp(sec,0,duration),st=steps.find(a=>t<a.end)??steps.at(-1),u=clamp((t-st.start)/st.seconds);
 if(st.kind==='travel'){const r=rows[st.i],q=smooth(u);return {line:st.i,fraction:1,done:st.i+1,inkCount:r.charStart+r.chars.length,inkProgress:(r.widthStart+r.width)/totalWidth,contact:false,x:st.from.x+(st.to.x-st.from.x)*q,z:st.from.z+(st.to.z-st.from.z)*q,lift:.42*Math.sin(Math.PI*u),writing:true,index:r.chars.length,total:r.chars.length};}
 const r=rows[st.i],f=u,px=r.width*f;let idx=0;while(idx<r.edges.length&&r.edges[idx]<=px+1e-5)idx++;
 if(r.path){const p=alongPath(r.path,f),q=n=>r.from.x+(n-r.path[0][0])*plan.kx;return {line:st.i,fraction:f,done:st.i,inkCount:r.charStart+idx,inkProgress:(r.widthStart+px)/totalWidth,contact:true,x:q(p[0]),z:r.from.z+(p[1]-r.path[0][1])*plan.kz,lift:0,writing:true,index:idx,total:r.chars.length};}
 return {line:st.i,fraction:f,done:st.i,inkCount:r.charStart+idx,inkProgress:(r.widthStart+px)/totalWidth,contact:true,x:r.from.x+(r.to.x-r.from.x)*f,z:r.from.z,lift:0,writing:true,index:idx,total:r.chars.length};
}
