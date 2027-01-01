// Refresh the local edition's public data from the original sources, then rebuild the sheet data beside it.
// Run from the repository root:  node scripts/refresh-local-data.mjs   (or: npm run data:refresh)
// It follows the same steps, in the same order, as the Pages publication (.github/workflows/pages.yml), with the
// previous local snapshot as the baseline instead of the previous Pages artifact.
// Writes only .pages-data (git-ignored); the previous snapshot is kept in .pages-data-previous. The committed design
// preview is never touched: the sheets are rebuilt into .pages-data/sheet-data, which the local server prefers.
// A source that fails keeps its previous value and original date (the app's own retention rule). A failed check is
// reported and the data is still written, so you can see what the check objected to.
// This runner only orchestrates: every step runs in the patched Node runtime that the data scripts require.
import {spawnSync} from 'node:child_process';
import {withSnapshotLock,beginSnapshot,completeSnapshot,restoreSnapshot} from './pages-snapshot.mjs';
import {existsSync} from 'node:fs';
import os from 'node:os';
import path from 'node:path';
const root=process.cwd();
if(!existsSync(path.join(root,'scripts','pages-data.mjs'))||!existsSync(path.join(root,'.pages-data')))throw Error('Run this from the Longhand Office folder, which needs an existing .pages-data snapshot.');
const local=process.env.LOCALAPPDATA||path.join(os.homedir(),'AppData','Local');
const node=[path.join(root,'.tools','security-node','node-v24.22.1-win-x64','node.exe'),path.join(local,'node-portable','node-v24.22.1-win-x64','node.exe')].find(existsSync)||process.execPath;
const python=[path.join(root,'.tools','yfinance','Scripts','python.exe')].find(existsSync)||'python';
const PREVIOUS='.pages-data-previous';
const failed=[],checks=[];
// Read again after the lock is released, to decide whether to publish.
let pricesOK=false;
const run=(label,cmd,args,{check=false,env={}}={})=>{console.log('\n== '+(check?'check: ':'')+label+' ('+new Date().toLocaleTimeString()+')');const r=spawnSync(cmd,args,{cwd:root,stdio:'inherit',env:{...process.env,...env}});if(r.status!==0){(check?checks:failed).push(label);console.log('!! '+(check?'CHECK FAILED ':'FAILED ')+label+(r.error?' ('+r.error.message+')':''));}return r.status===0;};
const js=(label,code,options)=>run(label,node,['-e',code],options);
await withSnapshotLock(root,async()=>{
const started=Date.now();
// An interrupted run is rolled back before its good copy could be replaced.
if(await beginSnapshot(root))console.log('The last refresh was interrupted. Restored the snapshot from before it.');
// 1. stock directory, valuation cash flows and the published stock snapshot
const directory=run('yahoo-stock-directory',python,['-I','scripts/yahoo-stock-directory.py']);
if(directory)run('valuation cash flows',python,['-I','scripts/collect-valuation-cashflows.py']);
// The parent holds the lease for the entire refresh, including child jobs.
pricesOK=directory&&js('pages-data (quotes, histories, fundamentals)',"import('./scripts/pages-data.mjs').then(m=>m.generatePagesData())");
// From here every history matches the manifest again.
if(pricesOK)await completeSnapshot(root);
else{await restoreSnapshot(root);console.log('Price step failed. Kept the previous snapshot.')}
for(const s of ['verify-valuation-data','verify-advanced-publication','verify-pages-universe'])run(s,node,['scripts/'+s+'.mjs'],{check:true});
// Under the parent snapshot lease, independent of slower macro jobs.
if(pricesOK&&!checks.length&&existsSync(path.join(root,'.forward-test'))){
 try{
  const {readFile}=await import('node:fs/promises');
  const {withVerifiedHistories}=await import('./pages-snapshot.mjs');
  const {publishForward}=await import('./forward-test.mjs');
  const input=path.join(root,'.pages-data'),manifest=JSON.parse(await readFile(path.join(input,'manifest.json'),'utf8'));
  await withVerifiedHistories(input,manifest,async base=>{
   await publishForward(base,manifest);
   const {publishScreener}=await import('./screener-data.mjs');
   await publishScreener(root,base,manifest);
  });
 }catch(error){checks.push('forward-test');console.error('Forward test paused',error.message)}
}
// An initialized Ensemble wave is local research only. Its review must never
// change the locked Trading Lab ledger or prevent publication of price data.
if(pricesOK&&!checks.length&&existsSync(path.join(root,'validation','ensemble-forward'))){
 try{
  const {runWave}=await import('./ensemble-forward.mjs');
  await runWave(root);
 }catch(error){failed.push('ensemble-forward');console.error('Ensemble review paused',error.message)}
}
if(pricesOK&&!checks.length&&existsSync(path.join(root,'.forward-test','seed.gz'))){
 run('historical leaderboard',node,['scripts/backtest-trading.mjs','validation/trading','.pages-data','--parallel','--publish']);
}
// 2. official rates, long market histories, FX
run('official-rates-data (US Treasury)',node,['scripts/official-rates-data.mjs']);
js('retain previous Treasury years that failed',`import('./scripts/official-rates-data.mjs').then(m=>m.retainOfficialRatesFile('.pages-data','${PREVIOUS}'))`);
for(const s of ['market-history-data','fx-history-data'])run(s,node,['scripts/'+s+'.mjs']);
// 3. macro, then keep the previous value of any series whose refresh failed
for(const s of ['macro-data','macro-context-data','macro-releases-data','macro-indicators-data','macro-extended-data'])run(s,node,['scripts/'+s+'.mjs']);
js('retain previous values for failed macro series',`import('./scripts/retain-macro-data.mjs').then(m=>m.retainMacroData('.pages-data','${PREVIOUS}'))`);
// the audits are repository scripts that import their sibling modules, so they run as the CI runs them (without -I)
run('audit-macro-extended',python,['scripts/audit-macro-extended.py','--baseline',PREVIOUS+'/macro-extended.json'],{check:true});
if(run('verify-macro-outlook',node,['scripts/verify-macro-outlook.mjs'],{check:true}))run('audit-macro-outlook',python,['scripts/audit-macro-outlook.py'],{check:true});
// 4. issuer evidence and source revisions against the previous snapshot
run('sec-fundamentals',node,['scripts/sec-fundamentals.mjs']);
js('source-integrity (revisions, reviewed IDX filings)',`import('./scripts/source-integrity-data.mjs').then(m=>m.collectSourceIntegrity({baseline:'${PREVIOUS}'}))`);
// 5. coverage, native price buckets, sheets
run('native-prices',node,['scripts/native-prices-data.mjs','.pages-data']);
// The parent already holds the snapshot lock. Keep chart-only observations separate from model inputs.
if(pricesOK)js('alternate sources and charts',"import('./scripts/refresh-series.mjs').then(m=>m.refreshSeries())");
run('data-coverage',node,['scripts/data-coverage.mjs']);
js('sheet-data',"import('./scripts/sheet-data.mjs').then(async m=>console.log(await m.buildSheetData(process.cwd(),'.pages-data','.pages-data/sheet-data')))");
const minutes=((Date.now()-started)/60000).toFixed(1);
console.log('\n'+(failed.length?'Done in '+minutes+' min with '+failed.length+' failed source step(s): '+failed.join(', ')+'. Their previous data was kept.':'Done in '+minutes+' min. Every source step succeeded.')+(checks.length?' Checks that failed: '+checks.join(', ')+'.':' Every check passed.')+' Reload the Office page; the running server reads the new files.');
process.exitCode=failed.length||checks.length?1:0;
});

// Serve the same completed histories in the local static edition on port
// 4188. The builder takes its own lease, so run it after the refresh unlocks.
if(!checks.length&&existsSync(path.join(root,'.forward-test'))&&existsSync(path.join(root,'dist/office/index.html'))){
 if(!run('sync local Trading Lab',node,['scripts/build-pages.mjs']))process.exitCode=1;
 else if(pricesOK&&existsSync('.tools/enable-market-publication')&&
  !run('publish market reports',node,['scripts/publish-trading.mjs']))process.exitCode=1;
}
