import {createHash} from 'node:crypto';
import {mkdir,mkdtemp,readFile,realpath,rm,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {setTimeout as sleep} from 'node:timers/promises';

// One OS-backed lease per checkout. No data or user records go in the lock
// database. SQLite releases the transaction even if the process is killed.
export async function withSnapshotLock(root,work,{timeout=20*60*1000}={}){
 const {DatabaseSync}=await import('node:sqlite');
 const resolved=await realpath(root);
 const key=createHash('sha256').update(process.platform==='win32'?resolved.toLowerCase():resolved).digest('hex');
 const db=new DatabaseSync(path.join(tmpdir(),'longhand-pages-'+key+'.sqlite'),{timeout:0});
 try{
  const deadline=performance.now()+timeout;
  for(;;){
   try{db.exec('BEGIN IMMEDIATE');break}
   catch(error){
    if(error.errcode!==5)throw error; // SQLITE_BUSY
    if(performance.now()>=deadline)throw Error('Pages snapshot busy. Retry when the current build or refresh finishes.');
    await sleep(250);
   }
  }
  return await work();
 }finally{db.close()}
}

// Pin the exact bytes checked against the manifest before touching dist.
// A partial or interrupted upstream update must leave the serving copy intact.
export async function withVerifiedHistories(input,manifest,build){
 const staged=await mkdtemp(path.join(tmpdir(),'longhand-histories-'));
 try{
  await mkdir(path.join(staged,'history'));
  for(const entry of manifest.histories){
   if(!/^history\/(US|IDX)-[A-Z]{1,6}(?:-(?:[A-Z]|P[A-Z]|WT|WTA|UN|RI))?\.json$/.test(entry.file)||
      entry.file!=='history/'+entry.market+'-'+entry.ticker+'.json')throw Error('Invalid public history path');
   const bytes=await readFile(path.join(input,entry.file));
   const {metadata:m,rows}=JSON.parse(bytes);
   if(m?.provider!=='yahoo'||m.market!==entry.market||m.ticker!==entry.ticker||
      m.currency!==(entry.market==='US'?'USD':'IDR')||m.currency!==entry.currency||
      !Number.isFinite(Date.parse(m.retrievedAt))||m.retrievedAt!==entry.retrievedAt||
      !Array.isArray(rows)||rows.length!==entry.rows||rows.length>15000)
    throw Error('Snapshot mismatch for '+entry.file+'. Finish the data refresh before rebuilding.');
   await writeFile(path.join(staged,entry.file),bytes,{flag:'wx'});
  }
  return await build(staged);
 }finally{await rm(staged,{recursive:true,force:true})}
}
