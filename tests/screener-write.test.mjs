import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,readFile,readdir,rename,rm,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {writeScreener} from '../scripts/screener-data.mjs';

for(const code of ['EPERM','EBUSY','EACCES','ENOSPC']){
 test('Screener preserves the old report during '+code,async t=>{
  const dir=await mkdtemp(join(tmpdir(),'screener-swap-'));
  t.after(()=>rm(dir,{recursive:true,force:true}));
  const file=join(dir,'screener.json'),waits=[];
  await writeFile(file,'old');
  let tries=0;
  const replace=async (temp,dest)=>{
   assert.equal(await readFile(dest,'utf8'),'old');
   assert.equal(await readFile(temp,'utf8'),'new');
   if(++tries<=2||code==='EACCES')throw Object.assign(Error(code),{code});
   await rename(temp,dest);
  };
  const write=writeScreener(file,'new',replace,ms=>waits.push(ms));
  const fail=code==='ENOSPC'||code==='EACCES';
  if(fail)await assert.rejects(write,{code});
  else await write;
  assert.deepEqual(waits,code==='ENOSPC'?[]:code==='EACCES'?[100,200,400,800,1600,3200]:[100,200]);
  assert.equal(await readFile(file,'utf8'),fail?'old':'new');
  assert.deepEqual(await readdir(dir),['screener.json']);
 });
}
