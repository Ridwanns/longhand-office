import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdir,mkdtemp,readFile,rm,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {withSnapshotLock,withVerifiedHistories} from '../scripts/pages-snapshot.mjs';

async function fixture(t){
 const dir=await mkdtemp(path.join(tmpdir(),'snapshot-test-'));
 t.after(()=>rm(dir,{recursive:true,force:true}));
 return dir;
}
test('a build waits for the writer, times out safely and releases after errors',async t=>{
 const dir=await fixture(t),order=[];
 let second;
 await withSnapshotLock(dir,async()=>{
  order.push('start');
  await assert.rejects(withSnapshotLock(dir,async()=>assert.fail(),{timeout:0}),/busy/);
  second=withSnapshotLock(dir,async()=>order.push('build'));
  await new Promise(resolve=>setTimeout(resolve,50));
  order.push('finish');
 });
 await second;
 assert.deepEqual(order,['start','finish','build']);
 await assert.rejects(withSnapshotLock(dir,async()=>{throw Error('interrupted')}),/interrupted/);
 await withSnapshotLock(dir,async()=>{});
});
test('US and IDX builds reject a torn manifest before output and retain the verified bytes',async t=>{
 const dir=await fixture(t);
 await mkdir(path.join(dir,'history'));
 const histories=[];
 for(const [market,ticker,currency] of [['US','AAPL','USD'],['IDX','BBCA','IDR']]){
  const metadata={market,ticker,currency,provider:'yahoo',retrievedAt:'2026-12-15T10:00:00Z'};
  const file='history/'+market+'-'+ticker+'.json';
  histories.push({...metadata,file,rows:0});
  await writeFile(path.join(dir,file),JSON.stringify({metadata,rows:[]}));
 }
 for(const bad of [{retrievedAt:'2026-12-16T10:00:00Z'},{currency:'USD'},{rows:1},{file:'../other.json'}]){
  await assert.rejects(withVerifiedHistories(dir,{histories:[histories[0],{...histories[1],...bad}]},()=>assert.fail()),/mismatch|path/);
 }
 let temp;
 await withVerifiedHistories(dir,{histories},async staged=>{
  temp=staged;
  const file=histories[0].file;
  const bytes=await readFile(path.join(dir,file));
  await writeFile(path.join(dir,file),'interrupted');
  assert.deepEqual(await readFile(path.join(staged,file)),bytes);
 });
 await assert.rejects(readFile(path.join(temp,histories[0].file)),{code:'ENOENT'});
});
