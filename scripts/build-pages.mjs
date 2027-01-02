import {observationAssets} from './observation-assets.mjs';
import {prepareHistory} from '../quant-history.js';
import {withSnapshotLock,withVerifiedHistories} from './pages-snapshot.mjs';
import {assertPatchedNode} from './node-security.mjs';
assertPatchedNode();
import {chartHistories,installSeries,writeCoverageReport} from './data-coverage.mjs';
import {versionMacroAssets} from './pages-asset-version.mjs';
import {copyFile,mkdir,readdir,readFile,writeFile,stat,unlink} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {validateOfficialRates} from '../official-rates-contract.js';
const root=fileURLToPath(new URL('../',import.meta.url)),dest=path.join(root,'dist','office');
const advancedFiles=['investment-context.js','investment-brief.js','investment-flow.js','workspace-health.js','stock-comparison.js','quant-mode.js','manual-archive.js','workspace-preferences.js','workspace-scope.js','continuity-store.js','data-status.js','drafts.js','complete-backup.js','prediction-math.js','prediction-ui.js','ticker-summary.js','advanced-math.js','advanced-worker.js','advanced-storage.js','advanced-ui.js','quant-navigation.js'];
const files=['official-rates.js','official-rates-contract.js','auto-valuation-math.js','auto-valuation-ui.js','ticker-study.js','ticker-storage.js','ticker-ui.js','research-math.js','research-ui.js','atlas-math.js','atlas-ui.js','atlas.css','style.css','rooms.css','theme.js','building.svg','office-sky.svg','catalogue.json','model.js','quant-math.js','quant-contract.js','quant-history.js','analysis-contract.js','research-history.js','office-workflows.js','public-quote-contract.js'];
const generated=['market-view.js','index.html','app.js','office-storage.js','office-extensions.js','quant-ui.js','market-terminal.js','market-catalogue.js','browser-api.js','browser-worker.js','browser-controls.js','browser.css','market-controls.js','market-coverage.js'];
files.push('macro-atlas.js','macro-atlas-data.js','macro-atlas-labels.js','macro-atlas.css','office-visual-system.css','motion-system.js');
['market-data-contract.js','market-data-adapters.js','market-data-research.js','market-data-worker.js','market-data-storage.js','market-data-service.js','market-data-ui.js','market-data.css'].forEach(f=>files.push(f));
files.push('secure-workspace.js','secure-workspace-crypto.js','secure-bootstrap.js','secure-workspace.css');
files.push('overview-data.js','overview-contract.js','overview-ui.js','overview-chart.js','overview.css','overview-desk.js','overview-model.js','overview-desk.css','overview-console.js','office-orbit.js','lunar-relief.webp','office-sunrise.webp','office-managers.js','office-managers.css','office-vistas.css','office-rooms.css','office-controls.css','trading-lab.css','office-horizon.css','office-horizon.js','office-globe.js','trading-lab.js','trading-chart.js','trading-drawings.js','trading-study.js','trading-forward.js','screener-model.js','quant-setups.js','trading-insights.js','trading-screener.js','linked-prices.js','trading-math.js','office-13f.js','manager-model.js','office-discovery.js','discovery-math.js','office-positioning.js','office-signals.js','office-transport.js','office-discovery.css','office-sky.js','office-textures.js','three-camera.js','office-swarm.js','quill-points.js','simulator-ui.js','simulator-math.js','simulator-evidence.js','simulator.css','lab-workbench.js','lab-scenarios.js','lab-workbench.css','overview-console.css','office-console.css','sheet-host.js','sheet-macro-page.js','sheet-macro-map.js','office-trace.js','sheet-macro-sections.js','sheet-macro-calendar.js','sheet-macro.css','sheet-markets-page.js','sheet-markets-desks.js','sheet-markets-lead.js','sheet-views.js','sheet-markets.css','sheet-skin.js','sheet-skin.css','sheet-records-page.js','sheet-records-sections.js','sheet-records.css','sheet-portfolio-page.js','sheet-portfolio.css');
files.push('office-identity.css','office-shell.css');
files.push('source-integrity.js','source-integrity-ui.js','idx-primary-ui.js');
files.push('valuation-analysis.js','valuation-analysis-ui.js');
files.push('chart-design.css','reading-details.js','idr-valuation.js','idx-quant-context.js');
files.push('fx-history-contract.js','chart-typography.js','native-prices.js','market-stream.js','market-stream.css');
files.push('macro-forecast.js','macro-forecast-ui.js','macro-indicators-contract.js','macro-indicators-ui.js');
files.push('macro-chart.js','macro-context-contract.js','macro-context-math.js','macro-context-ui.js','macro-context.css');
files.push('macro-releases-contract.js','macro-releases-ui.js','source-freshness.js','macro-extended-contract.js','macro-extended-ui.js','macro-navigation.js','macro-briefing.js','macro-winds.js');
files.push('workflow-continuity.js','workspace-refinement.css','macro-cycle.js');
files.push('encrypted-backup.js','sec-fundamentals-contract.js','official-fundamentals.js');
files.push('idx-msn-ui.js','idx-msn-contract.js');
files.push('market-history-contract.js');
files.push('macro-visuals.js','macro-map-data.js');
files.push('workspace-navigation.js','research-layout.js','research-lab.js','research-lab.css');
files.push('quant-charts.js','research-intent.js','macro-ui.js','macro-contract.js','macro.css','workspace-shell.js','workspace-shell.css');
files.push('model-accountability.js','portfolio-performance.js','performance-ui.js','research-workspace.css','quarterly-regime.js','private-vault-client.js','private-vault-ui.js');
files.push('portfolio-events.js','portfolio-reconciliation.js','portfolio-signals.js','portfolio-csv.js','portfolio-tools-ui.js','prediction-review.js','data-coverage.js','data-coverage-ui.js','portfolio-close-prices.js','portfolio-prices-ui.js','data-workflows.css');
files.push('model-comparison.js','model-comparison.css','equity-benchmark.js','shrinkage-forecast.js');
files.push('market-intelligence.js','market-intelligence.css','market-scan.js','stock-tools.js',
 'daily-changes.js','sector-rotation.js','market-watchlist.js','market-monitor.js','smart-screener.js','strategy-book.js','research-tools.js','market-models.js','market-insights.js','signal-math.js','stock-signals.js','signal-performance.js','signal-evidence.js');
files.push('ensemble-results.js','ensemble-schedule.js','ensemble-shift.js','ensemble-forecast.js');
files.push('rise-probability.js','forecast-panel.js','forecast-panel.css','adaptive-forecast.js',...advancedFiles,...observationAssets);
await withSnapshotLock(root,async()=>{
const input=path.join(root,'.pages-data'),manifest=JSON.parse(await readFile(path.join(input,'manifest.json'),'utf8'));if(manifest.format!=='longhand-public-market-data'||!Array.isArray(manifest.histories))throw Error('Generate public market data before building Pages.');
await withVerifiedHistories(input,manifest,async staged=>{
await mkdir(dest,{recursive:true});const allowed=new Set([...files,...generated,'office-entry.css','data','fonts','model','sheet-data']);
for(const existing of await readdir(dest))if(!allowed.has(existing))throw Error('Unexpected file in Pages output: '+existing);
for(const name of files)await copyFile(path.join(root,name),path.join(dest,name));
// Self-hosted identity fonts (OFL); the Pages CSP allows only same-origin fonts.
await mkdir(path.join(dest,'fonts'),{recursive:true});for(const name of await readdir(path.join(root,'fonts')))if(/^[a-z0-9-]+\.woff2$|^OFL-[A-Za-z]+\.txt$/.test(name))await copyFile(path.join(root,'fonts',name),path.join(dest,'fonts',name));else throw Error('Unexpected file in fonts/: '+name);
// The Overview's architectural model: the Blender assembly frames and manifests from design/preview/frames, nothing else.
await mkdir(path.join(dest,'model'),{recursive:true});for(const name of await readdir(path.join(root,'design','preview','frames')))if(/^build-(light|dark)(-(\d{2}|final)\.webp|\.json)$/.test(name))await copyFile(path.join(root,'design','preview','frames',name),path.join(dest,'model',name));
const load=name=>readFile(path.join(root,name),'utf8'),save=(name,s)=>writeFile(path.join(dest,name),s),replace=(s,old,value)=>{if(!s.includes(old))throw Error('Static build contract changed: '+old.slice(0,80));return s.replace(old,value);};
let marketView=await load('market-view.js');marketView=replace(marketView,"const historyFeedUrl='/api/market/history';","const historyFeedUrl=new URL('./data/market-history.json',import.meta.url);");await save('market-view.js',marketView);
let macro=await load('macro-ui.js');macro=replace(macro,"const macroFeedUrl='/api/market/macro/snapshot';","const macroFeedUrl=new URL('./data/macro.json',import.meta.url);");macro=replace(macro,"const refreshPolicy='Local automatic checks: every 5 minutes while this page is visible; official sources are acquired at most every 15 minutes. Indonesia remains a reviewed release snapshot. Auto-refresh is not real-time streaming.';","const refreshPolicy='Checks the published Pages snapshot every 5 minutes while visible. The publication pipeline is scheduled every 6 hours and may fail or be delayed. Indonesia remains a reviewed release snapshot. Auto-refresh is not real-time streaming.';");await save('macro-ui.js',macro);
for(const name of ['browser-api.js','browser-worker.js','browser-controls.js','browser.css','market-controls.js','market-coverage.js'])await copyFile(path.join(root,'pages',name),path.join(dest,name));
let index=await load('index.html');index=replace(index,'<title>Longhand Office</title>','<meta name="referrer" content="no-referrer"><meta http-equiv="Content-Security-Policy" content="default-src \'self\'; connect-src \'self\' https://raw.githubusercontent.com https://api.github.com https://ais.openwaters.io https://api.coingecko.com wss://streamer.finance.yahoo.com; frame-src https://s.tradingview.com https://www.tradingview-widget.com; script-src \'self\'; worker-src \'self\'; style-src \'self\'; img-src \'self\' data:; object-src \'none\'; base-uri \'none\'; form-action \'none\'"><title>Longhand Office</title>');index=replace(index,'</head>','<link rel="stylesheet" href="browser.css"><link rel="stylesheet" href="secure-workspace.css"></head>');index=index.replace('Local workspace','Browser workspace').replace('Local records & backups','Browser records & backups');index=replace(index,'<script type="module" src="app.js"></script>','<script type="module" src="secure-bootstrap.js"></script>');await save('index.html',index);
let storage=await load('office-storage.js');const classStart=storage.indexOf('export class OfficeStorage');if(classStart<0)throw Error('Storage build contract changed');storage="import {validate} from './model.js';\nimport {api,localStatus} from './browser-api.js';\nexport {api,localStatus};\n"+storage.slice(classStart);await save('office-storage.js',storage);
let app=await load('app.js');app=replace(app,"let KEY=preview?RECORD_KEY+'.'+previewKind+'-preview':RECORD_KEY;","let KEY='longhand-office.browser.records.'+new URL('.',location.href).pathname+'v1';");app=replace(app,"+button('Fetch IDX close','flowless',`data-id=\"${esc(p.id)}\"`,true)",'');app=app.replaceAll('SQLite','browser IndexedDB').replaceAll('Local vault active','Browser vault active').replaceAll('YOUR PRIVATE INVESTMENT WORKSPACE','YOUR INVESTMENT WORKSPACE').replaceAll('Connect a local vault first','Connect the browser vault first');app=replace(app,'<p>Your project folder is inside OneDrive; source files and any backups you save there may sync with your OneDrive account. Browser records are not written to that folder by this app.</p>','<p>This public application does not provide account-based synchronization. Backups you download remain your responsibility; clearing this site’s browser data removes this device’s stored records.</p>');app=app.replaceAll('Browser storage is not encrypted or protected by an app login.','The security bar shows the active mode: encrypted device vault or temporary guest memory.').replaceAll('Separate unencrypted device cache','Separate device cache protected by the active storage mode').replaceAll('a separate, unencrypted device cache','a separate device cache protected by the active storage mode');await save('app.js',app);
let extensions=await load('office-extensions.js');const vaultStart=extensions.indexOf('export function vaultPanel');if(vaultStart<0)throw Error('Vault UI build contract changed');extensions=extensions.slice(0,vaultStart)+`export function vaultPanel(storage){return '<section class="vault-panel"><p class="eyebrow">BROWSER VAULT / THIS DEVICE</p><h2>'+(storage.marker?'Connected to the browser vault.':'Keep records in the browser vault.')+'</h2><p>IndexedDB stores records, immutable analyses and recovery snapshots on this browser profile. This is not a synchronized server account. Export complete backups before changing devices or clearing site data.</p><p id="vault-location">Reading browser storage…</p>'+(storage.marker?'<button class="secondary" data-action="vault-backups">Show recovery snapshots</button>':'<button class="primary" data-action="migrate">Back up & connect browser vault</button>')+'<div id="vault-recovery"></div><p class="quiet-note">No private records are uploaded. Use the security bar to lock the encrypted device vault. Guest visits are temporary and do not persist private records.</p></section>';}
export async function mountVault(storage){try{const s=await localStatus(),el=document.querySelector('#vault-location');if(el)el.textContent=s.database+(storage.marker?' · revision '+storage.revision:' · browser record storage currently active');}catch(e){document.querySelector('#vault-location')?.replaceChildren(document.createTextNode(e.message));}}\n`;await save('office-extensions.js',extensions);
let quant=await load('quant-ui.js');quant=quant.replaceAll('Default · live US / Flowless IDX','Default · published Yahoo').replaceAll('LOCAL COMPUTATION','BROWSER COMPUTATION').replaceAll('IDX · local history','IDX · published history').replaceAll('Persistent local runs','Persistent browser runs').replaceAll('Reading the local archive','Reading this browser archive').replaceAll('IDX adjusted prices exclude dividends.','Published Yahoo adjusted prices are retrieval-vintage proxies for splits/dividends.').replaceAll('Waiting for the local server.','Waiting for this browser.').replaceAll('local server','browser worker').replaceAll('Source was not refreshed or refitted. Use Rerun for fresh acquisition.','The retained snapshot was reused. New runs use the published acquisition vintage.');await save('quant-ui.js',quant);
let market=await load('market-terminal.js');market="import {browserMarketFetch} from './browser-api.js';\n"+market;market=replace(market,'await fetch(path+','await browserMarketFetch(path+');market=replace(market,"q.provider!=='flowless'||q.currency!=='IDR'||q.realtime!==false","q.provider!=='yahoo'||q.currency!=='IDR'||q.realtimeVerified!==false");market=market.replaceAll("category==='idx'?'FLOWLESS / DAILY CLOSE':'YAHOO FINANCE / SNAPSHOT'","'YAHOO FINANCE / PUBLISHED SNAPSHOT'").replaceAll("category==='idx'?'IDX / SOURCE READS':'SOURCE SNAPSHOTS'","'DATED PUBLISHED SNAPSHOTS'").replaceAll("category==='idx'?'session':'time'","'time'").replaceAll('Daily data, not real-time.','Published snapshot; real-time and delay are unverified.').replaceAll('Daily close (EOD)','Regular-session snapshot').replaceAll('FLOWLESS DAILY CLOSE','YAHOO FINANCE');await save('market-terminal.js',market);
market=replace(market,'IDX Flowless remains daily data; other delays may be unknown.','Prices use a separate source refresh scheduled every 5 minutes, but scheduled runs often start hours apart; research histories update with the full publication. The source time on each price is what counts. Real-time and source delay remain unverified.');await save('market-terminal.js',market);
let catalogue=await load('market-catalogue.js');catalogue=catalogue.replaceAll('IDX stocks from your local Flowless data.','IDX stocks from the dated public Yahoo snapshot.').replaceAll('Local Flowless · daily closing prices (EOD).','Yahoo Finance · dated published snapshots · real-time unverified.');await save('market-catalogue.js',catalogue);
await save('private-vault-ui.js', `export function privateVaultPanel(){return '<section class="private-vault-panel"><h2>Private storage on this device</h2><p>Normal visits use browser storage. An existing saved vault can be opened separately. Remote checkpoint services are disabled in this public edition.</p></section>';}export function installPrivateVault(){}`);
for(const name of ['complete-backup.js','market-data-ui.js','encrypted-backup.js']){
 let text=await readFile(path.join(dest,name),'utf8');
 text=text.replaceAll('Only this file is encrypted. Active browser/SQLite records and earlier plain exports remain unencrypted. Your password is not stored or uploaded.','This export has its own password. Normal active records use browser storage. An explicitly opened vault is encrypted, and temporary sessions use memory only. Earlier plain exports remain unencrypted. Your password is not uploaded.').replaceAll('A restored workspace uses ordinary unencrypted device storage.','A restored workspace follows the current browser, explicitly opened vault or temporary session.').replaceAll('Separate unencrypted device cache, maximum 4 MB.','Separate device cache, maximum 4 MB. Normal browser records are unencrypted. An explicitly opened vault encrypts its cache.');
 await save(name,text);
}
manifest.codeHash=createHash('sha256').update(JSON.stringify(await Promise.all(['quant-math.js','quant-contract.js','quant-history.js','pages/browser-worker.js'].map(load)))).digest('hex');
await mkdir(path.join(dest,'data','history'),{recursive:true});await copyFile(path.join(input,'market.json'),path.join(dest,'data','market.json'));await copyFile(path.join(input,'fundamentals.json'),path.join(dest,'data','fundamentals.json'));
const {validateFxHistory}=await import('../fx-history-contract.js');
validateFxHistory(JSON.parse(await readFile(path.join(input,'fx-history.json'),'utf8')));
await copyFile(path.join(input,'fx-history.json'),path.join(dest,'data','fx-history.json'));
const chartFeed=await chartHistories(JSON.parse(await readFile(path.join(input,'market-history.json'),'utf8')));
await writeFile(path.join(dest,'data','market-history.json'),JSON.stringify(chartFeed));
validateOfficialRates(JSON.parse(await readFile(path.join(input,'official-rates.json'),'utf8')));
await copyFile(path.join(input,'official-rates.json'),path.join(dest,'data','official-rates.json'));
const {validateMacroFeed}=await import('../macro-contract.js');
validateMacroFeed(JSON.parse(await readFile(path.join(input,'macro.json'),'utf8')));
await copyFile(path.join(input,'macro.json'),path.join(dest,'data','macro.json'));
const {validateMacroContext}=await import('../macro-context-contract.js');
validateMacroContext(JSON.parse(await readFile(path.join(input,'macro-context.json'),'utf8')));
await copyFile(path.join(input,'macro-context.json'),path.join(dest,'data','macro-context.json'));
const {validateMacroReleases}=await import('../macro-releases-contract.js');
validateMacroReleases(JSON.parse(await readFile(path.join(input,'macro-releases.json'),'utf8')));
await copyFile(path.join(input,'macro-releases.json'),path.join(dest,'data','macro-releases.json'));
const {validateMacroExtended}=await import('../macro-extended-contract.js');
validateMacroExtended(JSON.parse(await readFile(path.join(input,'macro-extended.json'),'utf8')));
await copyFile(path.join(input,'macro-extended.json'),path.join(dest,'data','macro-extended.json'));
const {validateMacroIndicators}=await import('../macro-indicators-contract.js');
validateMacroIndicators(JSON.parse(await readFile(path.join(input,'macro-indicators.json'),'utf8')));
await copyFile(path.join(input,'macro-indicators.json'),path.join(dest,'data','macro-indicators.json'));
const {validateSecFeed}=await import('../sec-fundamentals-contract.js');
const secFile=path.join(input,'sec-fundamentals.json');
validateSecFeed(JSON.parse(await readFile(secFile,'utf8')));
await copyFile(secFile,path.join(dest,'data','sec-fundamentals.json'));
for(const h of manifest.histories){await copyFile(path.join(staged,h.file),path.join(dest,'data',h.file));
 // Recount the published cutoff under the current gap policy without changing it.
 if(h.market==='IDX'&&h.modelCutoff){
  const history=JSON.parse(await readFile(path.join(staged,h.file),'utf8'));
  h.modelObservations=prepareHistory(history.rows,{market:h.market,cutoff:h.modelCutoff,basis:'adjusted'},history.metadata).observations.length;
 }
}
await writeFile(path.join(dest,'data','manifest.json'),JSON.stringify(manifest));
const expected=new Set(manifest.histories.map(h=>path.basename(h.file)));for(const file of await readdir(path.join(dest,'data','history')))if(!expected.has(file)){if(!/^(US|IDX)-[A-Z]{1,6}(?:-(?:[A-Z]|P[A-Z]|WT|WTA|UN|RI))?\.json$/.test(file))throw Error('Unexpected history in output: '+file);await unlink(path.join(dest,'data','history',file));}
const {validateSourceIntegrity,validateIdxEvidence}=await import('../source-integrity.js');
for(const [name,validator] of [['source-integrity',validateSourceIntegrity],['idx-primary',validateIdxEvidence]]){validator(JSON.parse(await readFile(path.join(input,name+'.json'),'utf8')));await copyFile(path.join(input,name+'.json'),path.join(dest,'data',name+'.json'));}
await installSeries(input,dest+'/data');
await writeFile(path.join(dest,'data','quote-sessions.json'),await readFile(path.join(root,'sources','nasdaq-etf-sessions.json')),{flag:'wx'}).catch(e=>{if(e.code!=='EEXIST')throw e});
await writeCoverageReport(dest+'/data');
// Ported design sheets: rebuild their data from this .pages-data with the design builders, then publish it as JSON.
{const {buildSheetData}=await import('./sheet-data.mjs');const report=await buildSheetData(root,input,path.join(dest,'sheet-data'),undefined,path.join(dest,'data'));if(report.records!=='rebuilt')throw Error('Records must use the coverage report generated by this build.');}
const {intelligenceSnapshot}=await import('./intelligence-data.mjs');
await writeFile(path.join(dest,'data','market-intelligence.json'),JSON.stringify(await intelligenceSnapshot(input)));
const {writeOverviewSnapshot}=await import('./overview-data.mjs');
await copyFile(path.join(root,'sources','world-indices.json'),path.join(dest,'data','world-indices.json'));
await writeOverviewSnapshot(input,path.join(dest,'data','overview.json'));
try{const feed=JSON.parse(await readFile(path.join(input,'native-prices.json'),'utf8'));const {writeNativePriceFiles}=await import('./native-prices-data.mjs');await writeNativePriceFiles(feed,dest+'/data');}catch(e){if(e.code!=='ENOENT')throw e;}
const uiFiles=[...new Set([...files,...generated])].filter(f=>f==='index.html'||f==='office-sky.svg'||/\.(?:js|css)$/.test(f));
// Reuse the public price validation. Only the strip needs to render before
// the full histories are requested by the detailed charts.
const {funds,fundBars}=await import('../global-markets.js');
const publishedTape={};
for(const [id] of funds.slice(0,6)){
 const file='history/US-'+id+'.json';
 if(!manifest.histories.some(entry=>entry.file===file))continue;
 const bars=fundBars(JSON.parse(await readFile(path.join(dest,'data',file),'utf8')),id);
 if(bars.length>=2)publishedTape[id]=bars.slice(-2).map(({date,rawClose})=>({date,rawClose}));
}
await save('global-markets.js',replace(await load('global-markets.js'),'const publishedTape={};','const publishedTape='+JSON.stringify(publishedTape)+';'));
const versioned=versionMacroAssets(Object.fromEntries(await Promise.all(uiFiles.map(async file=>[file,await readFile(path.join(dest,file),'utf8')]))));
for(const [file,source]of Object.entries(versioned.assets))await writeFile(path.join(dest,file),source);
// Only initialized local workspaces have a forward ledger.
if(!process.env.CI){
 const {publishForward}=await import('./forward-test.mjs');
 await publishForward(staged,manifest);
 if(await stat(path.join(root,'.forward-test')).then(()=>true,e=>{if(e.code==='ENOENT')return false;throw e})){
  const {publishScreener}=await import('./screener-data.mjs');
  await publishScreener(root,staged,manifest);
  const report=path.join(input,'leaderboard.json'),target=path.join(dest,'data','leaderboard.json');
  try{
   const content=await readFile(report,'utf8');
   if(JSON.parse(content).published===(manifest.historyRevision||manifest.publishedAt)){
    await writeFile(target,content);
   }else await unlink(target);
  }catch(e){
   if(e.code!=='ENOENT')throw e;
   await unlink(target).catch(err=>{if(err.code!=='ENOENT')throw err});
  }
 }
}
console.log('Macro interface asset version: '+versioned.version);
console.log('Built working browser Office with '+manifest.histories.length+' published histories. No database, personal records, backend scripts or validation artifacts included.');
});
});
