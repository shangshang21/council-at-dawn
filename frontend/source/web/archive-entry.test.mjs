import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const entry=readFileSync(new URL('./archive-entry.js',import.meta.url),'utf8');
const html=readFileSync(new URL('./live.html',import.meta.url),'utf8');
const css=readFileSync(new URL('./archive-entry.css',import.meta.url),'utf8');
const run=async (res)=>{
 const count={textContent:''},stored={},attrs={},el={hidden:true,querySelector:()=>count,style:{setProperty:(name,value)=>{stored[name]=value}},setAttribute:(k,v)=>{attrs[k]=v}};
 const calls=[];
 vm.runInNewContext(entry,{document:{getElementById:id=>{assert.equal(id,'history-book');return el;}},fetch:(url,opts)=>{calls.push([url,opts.cache,opts.credentials]);return Promise.resolve(res)}});
 await new Promise(r=>setImmediate(r));
 return {el,count,stored,attrs,calls};
};
test('valid archived meeting count controls actual paper stack thickness', async()=>{
 const x=await run({ok:true,json:async()=>Array.from({length:10},(_,i)=>({id:String(i+1)}))});
 assert.equal(x.count.textContent,'10');assert.equal(x.stored['--paper-thick'],'10px');assert.equal(x.el.hidden,false);assert.match(x.attrs['aria-label'],/10场模拟会议/);
 assert.deepEqual(x.calls,[['./meetings.json','no-store','same-origin']]);
});
test('no archive or bad records never fake a count', async()=>{
 for(const res of [{ok:false},{ok:true,json:async()=>[]},{ok:true,json:async()=>[{}]}]) {
  const x=await run(res);assert.equal(x.el.hidden,true);assert.equal(x.count.textContent,'');
 }
});
test('release connection policy preserves only public quote hosts and same-origin archive; link points to archive',()=>{
 assert.match(html,/<meta http-equiv="Content-Security-Policy" content="connect-src 'self' https:\/\/www\.okx\.com wss:\/\/ws\.okx\.com">/);
 assert.match(html,/href="archive.html" id="history-book" hidden/);
 assert.match(html,/<script type="module" src="archive-entry.js"><\/script>/);
 assert.match(css,/#history-book\{[^}]*display:none/);
 assert.match(css,/body\[data-phase=idle\]:not\(\[data-state=running\]\)/);
 assert.match(css,/body\[data-phase=finished\]\[data-complete=true\]/);
});
