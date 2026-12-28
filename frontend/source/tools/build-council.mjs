import {build} from 'esbuild';
import fs from 'node:fs';import path from 'node:path';
const S=path.resolve(import.meta.dirname,'..'),O=path.resolve(S,'../docs');
fs.mkdirSync(O,{recursive:true});
// Self-contained archive-offline.html is a private download artifact, not a public server route.
fs.rmSync(path.join(O,'archive-offline.html'),{force:true});
for(const f of fs.readdirSync(O))if(/^council-.*\.js(?:\.LEGAL\.txt)?$/.test(f)||/^live-app\.js(?:\.LEGAL\.txt)?$/.test(f))fs.unlinkSync(path.join(O,f));
await build({entryPoints:{'live-app':S+'/web/live-app.js'},bundle:true,splitting:true,format:'esm',outdir:O,target:['chrome94','safari15.4','firefox100'],minify:true,legalComments:'linked',chunkNames:'council-[hash]'});
fs.cpSync(S+'/public/council-stills',O+'/council-stills',{recursive:true});
fs.cpSync(S+'/public/fonts',O+'/fonts',{recursive:true});
fs.cpSync(S+'/public/sound',O+'/sound',{recursive:true});
for(const f of ['live.html','live.css','archive-entry.css','archive-entry.js','archive.html','archive.js','meetings.json'])fs.copyFileSync(S+'/web/'+f,O+'/'+f);
console.log('Council live view built; original comic preserved.');

for(const f of ['index.html','showcase.css'])fs.copyFileSync(S+'/web/'+f,O+'/'+f);
