import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {mkdtemp,mkdir,readFile,rm,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';

test('Records uses the selected coverage report even when a stale local report exists',async t=>{
 const root=await mkdtemp(join(tmpdir(),'records-coverage-'));
 t.after(()=>rm(root,{recursive:true,force:true}));
 await mkdir(join(root,'.pages-data'));
 const now='2026-12-13T00:00:00Z';
 const local=join(root,'.pages-data','data-coverage.json'),published=join(root,'data-coverage.json');
 for(const [path,generatedAt] of [[local,'2026-11-13T00:00:00Z'],[published,now]])
  await writeFile(path,JSON.stringify({generatedAt,records:[]}));
 for(const [args,date] of [[[published],now],[[],'2026-11-13T00:00:00Z']]){
  execFileSync(process.execPath,['design/build/build_records_sheet.mjs',root,now,...args],
   {env:{...process.env,LH_SHEET_OUT:root}});
  const js=await readFile(join(root,'records-sheet.js'),'utf8');
  const report=JSON.parse(js.split('window.RECORDS=')[1].trim().slice(0,-1));
  assert.equal(report.generatedAt,date);
 }
});
