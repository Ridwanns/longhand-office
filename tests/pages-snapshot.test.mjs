import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdir,mkdtemp,readFile,rm,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {withSnapshotLock,withVerifiedHistories,beginSnapshot,completeSnapshot,restoreSnapshot,installHistories} from '../scripts/pages-snapshot.mjs';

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
test('an interrupted refresh is rolled back before its good copy is replaced',async t=>{
 const dir=await fixture(t),current=path.join(dir,'.pages-data'),previous=path.join(dir,'.pages-data-previous');
 const put=async(folder,value)=>{await mkdir(folder,{recursive:true});await writeFile(path.join(folder,'manifest.json'),value)};
 const get=folder=>readFile(path.join(folder,'manifest.json'),'utf8');
 await put(current,'good');
 assert.equal(await beginSnapshot(dir),false);
 await put(current,'torn');
 await writeFile(path.join(current,'stray.json'),'{}');
 // Killed here. The next run must not copy the torn data over the good copy.
 assert.equal(await beginSnapshot(dir),true);
 assert.deepEqual([await get(current),await get(previous)],['good','good']);
 await assert.rejects(readFile(path.join(current,'stray.json')),{code:'ENOENT'});
 await put(current,'new');
 await completeSnapshot(dir);
 assert.equal(await beginSnapshot(dir),false);
 assert.deepEqual([await get(current),await get(previous)],['new','new']);
 await put(current,'failed');
 await restoreSnapshot(dir);
 assert.equal(await get(current),'new');
 assert.equal(await beginSnapshot(dir),false);
});
test('a rollback without a good copy leaves the current snapshot alone',async t=>{
 const dir=await fixture(t),file=path.join(dir,'.pages-data','manifest.json');
 await mkdir(path.dirname(file));
 await writeFile(file,'only');
 await assert.rejects(restoreSnapshot(dir),{code:'ENOENT'});
 assert.equal(await readFile(file,'utf8'),'only');
});
test('finished histories replace the served ones together',async t=>{
 const dir=await fixture(t),staged=path.join(dir,'.incoming'),files=['history/US-AAPL.json','history/IDX-BBCA.json'];
 for(const base of [dir,staged]){
  await mkdir(path.join(base,'history'),{recursive:true});
  for(const file of files)await writeFile(path.join(base,file),base===dir?'old':'new');
 }
 await writeFile(path.join(dir,'history/US-KO.json'),'retained');
 await installHistories(staged,dir,files);
 for(const file of files)assert.equal(await readFile(path.join(dir,file),'utf8'),'new');
 assert.equal(await readFile(path.join(dir,'history/US-KO.json'),'utf8'),'retained');
 await assert.rejects(readFile(path.join(staged,files[0])),{code:'ENOENT'});
});
