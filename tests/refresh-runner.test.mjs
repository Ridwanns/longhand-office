import {test} from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {copyFile,mkdir,mkdtemp,readFile,rm,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const scripts=path.join(path.dirname(fileURLToPath(import.meta.url)),'..','scripts');
// The real runner and snapshot helpers, with every collection step stubbed out.
async function runRefresh(t,{priceStep,failDirectory=false}){
 const dir=await mkdtemp(path.join(tmpdir(),'refresh-test-'));
 t.after(()=>rm(dir,{recursive:true,force:true}));
 const put=async(file,text='')=>{await mkdir(path.dirname(path.join(dir,file)),{recursive:true});await writeFile(path.join(dir,file),text)};
 const mark=name=>"import {appendFileSync} from 'node:fs';appendFileSync('ran.txt','"+name+"\\n');";
 for(const file of ['refresh-local-data.mjs','pages-snapshot.mjs']){await mkdir(path.join(dir,'scripts'),{recursive:true});await copyFile(path.join(scripts,file),path.join(dir,'scripts',file))}
 await put('scripts/pages-data.mjs','export async function generatePagesData(){'+priceStep+'}');
 await put('scripts/refresh-series.mjs',mark('series')+'export async function refreshSeries(){}');
 await put('scripts/official-rates-data.mjs','export async function retainOfficialRatesFile(){}');
 await put('scripts/retain-macro-data.mjs','export async function retainMacroData(){}');
 await put('scripts/source-integrity-data.mjs','export async function collectSourceIntegrity(){}');
 await put('scripts/sheet-data.mjs','export async function buildSheetData(){}');
 await put('scripts/forward-test.mjs','export async function publishForward(){}');
 await put('scripts/screener-data.mjs','export async function publishScreener(){}');
 for(const name of ['verify-valuation-data','verify-advanced-publication','verify-pages-universe','market-history-data','fx-history-data','macro-data',
  'macro-context-data','macro-releases-data','macro-indicators-data','macro-extended-data','verify-macro-outlook','sec-fundamentals','data-coverage','native-prices-data','backtest-trading'])
  await put('scripts/'+name+'.mjs');
 for(const name of ['yahoo-stock-directory','collect-valuation-cashflows','audit-macro-extended','audit-macro-outlook'])await put('scripts/'+name+'.py');
 if(failDirectory)await put('scripts/yahoo-stock-directory.py','raise SystemExit(1)');
 await put('scripts/build-pages.mjs',mark('build'));
 await put('scripts/publish-trading.mjs',mark('publish'));
 await put('.pages-data/manifest.json','{"histories":[]}');
 await put('.forward-test/seed.gz');
 await put('dist/office/index.html');
 await put('.tools/enable-market-publication');
 const env={...process.env,LOCALAPPDATA:path.join(dir,'local')};
 delete env.NODE_TEST_CONTEXT;
 const result=spawnSync(process.execPath,['scripts/refresh-local-data.mjs'],{cwd:dir,env,encoding:'utf8',timeout:120000});
 const ran=await readFile(path.join(dir,'ran.txt'),'utf8').catch(()=>'');
 return {result,ran:ran.split('\n').filter(Boolean)};
}
test('a clean refresh builds the local edition and then publishes it',async t=>{
 const {result,ran}=await runRefresh(t,{priceStep:''});
 assert.equal(result.status,0,result.stdout+result.stderr);
 assert.deepEqual(ran,['series','build','publish']);
});
test('a failed price step still builds but never publishes',async t=>{
 const {result,ran}=await runRefresh(t,{priceStep:"throw Error('source down')"});
 assert.equal(result.status,1,result.stdout+result.stderr);
 assert.deepEqual(ran,['build']);
});
test('directory outage keeps the old snapshot without republishing stale inputs',async t=>{
 const {result,ran}=await runRefresh(t,{failDirectory:true,priceStep:"console.log('unexpected generation')"});
 assert.equal(result.status,1,result.stdout+result.stderr);
 assert.doesNotMatch(result.stdout,/unexpected generation/);
 assert.deepEqual(ran,['build']);
});
