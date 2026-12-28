import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync,readdirSync} from 'node:fs';

const docs=new URL('../../docs/',import.meta.url);
const pages={
 'live.html':['live-app.js','live.css','archive-entry.css','archive-entry.js'],
 'archive.html':['archive.js'],
 'index.html':['showcase.css']
};
test('production HTML uses content-addressed script and style URLs, canonical assets retained',()=>{
 for(const [page,assets] of Object.entries(pages)){
  const html=readFileSync(new URL(page,docs),'utf8');
  const source=readFileSync(new URL('./'+page,import.meta.url),'utf8');
  for(const asset of assets){
   const binary=readFileSync(new URL(asset,docs));
   const hash=createHash('sha256').update(binary).digest('hex').slice(0,16);
   const ext=asset.slice(asset.lastIndexOf('.')),base=asset.slice(0,-ext.length);
   const name=base+'.'+hash+ext;
   assert(html.includes('="'+name+'"'),page+' missing '+name);
   assert(!html.includes('="'+asset+'"'),page+' still uses canonical cached URL '+asset);
   assert(source.includes('="'+asset+'"'),page+' source must stay canonical');
   assert.deepEqual(readFileSync(new URL(name,docs)),binary);
   assert.deepEqual(readdirSync(docs).filter(f=>f.startsWith(base+'.')&&f.endsWith(ext)&&/^[0-9a-f]{16}$/.test(f.slice(base.length+1,-ext.length))),[name]);
  }
 }
});
