import {build} from 'esbuild';
import fs from 'node:fs';import path from 'node:path';
import {createHash} from 'node:crypto';
const S=path.resolve(import.meta.dirname,'..'),O=path.resolve(S,'../docs');
fs.mkdirSync(O,{recursive:true});
// Self-contained archive-offline.html is a private download artifact, not a public server route.
fs.rmSync(path.join(O,'archive-offline.html'),{force:true});
for(const f of fs.readdirSync(O))if(/^council-.*\.js(?:\.LEGAL\.txt)?$/.test(f)||/^live-app\.js(?:\.LEGAL\.txt)?$/.test(f))fs.unlinkSync(path.join(O,f));
await build({entryPoints:{'live-app':S+'/web/live-app.js'},bundle:true,splitting:true,format:'esm',outdir:O,target:['chrome94','safari15.4','firefox100'],minify:true,legalComments:'linked',chunkNames:'council-[hash]'});
fs.cpSync(S+'/public/council-stills',O+'/council-stills',{recursive:true});
fs.cpSync(S+'/public/fonts',O+'/fonts',{recursive:true});
fs.cpSync(S+'/public/sound',O+'/sound',{recursive:true});
for(const f of ['live.css','archive-entry.css','archive-entry.js','archive.js','meetings.json','showcase.css'])fs.copyFileSync(S+'/web/'+f,O+'/'+f);
// Version static script/style filenames by their actual content so browsers and
// CDNs cannot pair freshly deployed HTML with an older cached app. Canonical
// asset URLs remain as compatibility copies; source HTML remains unversioned.
const assets=['live-app.js','live.css','archive-entry.css','archive-entry.js','archive.js','showcase.css'];
const versions=new Map();
for(const asset of assets){
 const ext=path.extname(asset),base=path.basename(asset,ext);
 const bytes=fs.readFileSync(path.join(O,asset));
 const version=createHash('sha256').update(bytes).digest('hex').slice(0,16);
 const name=base+'.'+version+ext;
 for(const f of fs.readdirSync(O))
  if(f!==name&&f.startsWith(base+'.')&&f.endsWith(ext)&&/^[0-9a-f]{16}$/.test(f.slice(base.length+1,-ext.length)))fs.unlinkSync(path.join(O,f));
 fs.writeFileSync(path.join(O,name),bytes);
 versions.set(asset,name);
}
for(const f of ['live.html','archive.html','index.html']){
 let html=fs.readFileSync(path.join(S,'web',f),'utf8');
 html=html.replace(/\b(src|href)="([^"]+)"/g,(whole,attr,name)=>versions.has(name)?attr+'="'+versions.get(name)+'"':whole);
 fs.writeFileSync(path.join(O,f),html);
}
console.log('Council live view built; original comic preserved, script/style URLs versioned by content.');
