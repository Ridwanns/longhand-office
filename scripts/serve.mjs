import {observationAssets,serveObservations} from './observation-assets.mjs';
import {assertPatchedNode} from './node-security.mjs';
assertPatchedNode();
import http from 'node:http';
import {readFile,stat} from 'node:fs/promises';
import path from 'node:path';
import {readFlowlessPrice,readFlowlessStatus} from './flowless-adapter.mjs';
import {localUsPrice} from './local-us-price.mjs';
import {readMarketSnapshot} from './market-adapter.mjs';
import {createLocalAPI} from './local-api.mjs';
import {readLocalMsn,localMsnSymbols} from './idx-msn-adapter.mjs';
import {readMarketHistories} from './market-history-data.mjs';
import {readMacroSnapshot} from './macro-adapter.mjs';
import {readFxHistory} from './fx-history-data.mjs';
import {writeOverviewSnapshot} from './overview-data.mjs';
const root = process.cwd();
// The built Pages overview is preferred. Without a build, assemble the same
// validated snapshot from the local public data and reuse it until those
// source files change. Only public publication files are read.
let overviewCache=null;
async function readLocalOverview(){
 const input=path.join(root,'.pages-data'),names=['market-history','macro','macro-context','macro-releases','macro-extended','fx-history','official-rates'];
 const times=await Promise.all(names.map(name=>stat(path.join(input,name+'.json')).then(s=>s.mtimeMs,()=>0))),key=times.join(':');
 // A Pages build is used only while it is at least as new as the local public data, so a refresh is never hidden by an old build.
 const built=path.join(root,'dist','office','data','overview.json'),builtAt=await stat(built).then(s=>s.mtimeMs,()=>0);
 if(builtAt&&builtAt>=Math.max(...times))return readFile(built);
 if(overviewCache?.key!==key){const destination=path.join(input,'overview.json');await writeOverviewSnapshot(input,destination);overviewCache={key,body:await readFile(destination)};}
 return overviewCache.body;
}
let intelligenceCache,scanCache;
async function readLocalScan(){
 const dir=path.join(root,'.pages-data');
 const tradingDir=path.join(root,'dist','office','data');
 const key=(await stat(path.join(dir,'manifest.json'))).mtimeMs+':'+await stat(path.join(tradingDir,'screener.json')).then(s=>s.mtimeMs,()=>0);
 if(scanCache?.key!==key){
  const {localScan,buildScan}=await import('./market-scan.mjs');
  const body=localScan(dir,path.join(root,'.tools','local-market-scan'),(folder,opts)=>buildScan(folder,{...opts,tradingDir}));
  scanCache={key,body};
  body.catch(()=>{if(scanCache?.body===body)scanCache=null;});
 }
 return scanCache.body;
}
async function readLocalIntelligence(){
 const dir=path.join(root,'.pages-data');
 const times=await Promise.all(['manifest','market','fundamentals','macro','market-history'].map(async name=>(await stat(path.join(dir,name+'.json'))).mtimeMs));
 const key=times.join(':');
 if(intelligenceCache?.key!==key){
  const {intelligenceSnapshot}=await import('./intelligence-data.mjs');
  const body=intelligenceSnapshot(dir).then(data=>JSON.stringify(data));
  intelligenceCache={key,body};
  body.catch(()=>{if(intelligenceCache?.body===body)intelligenceCache=null;});
 }
 return intelligenceCache.body;
}
const portIndex=process.argv.indexOf('--port'),port=portIndex<0?4173:Number(process.argv[portIndex+1]);
if(![4173,4174].includes(port))throw Error('Only local workspace port 4173 and isolated test port 4174 are supported.');
const files = new Set(['index.html','style.css','app.js','model.js','theme.js','market-terminal.js','market-catalogue.js','building.svg','office-sky.svg','catalogue.json']);
['overview-ui.js','overview-chart.js','overview-data.js','overview-contract.js','overview.css','native-prices.js','market-stream.js','market-stream.css','overview-desk.js','overview-model.js','overview-desk.css','overview-console.js','office-orbit.js','lunar-relief.webp','office-sunrise.webp','office-managers.js','office-managers.css','office-vistas.css','office-rooms.css','office-controls.css','trading-lab.css','office-horizon.css','office-horizon.js','office-globe.js','trading-lab.js','trading-chart.js','trading-drawings.js','trading-study.js','trading-forward.js','screener-model.js','quant-setups.js','trading-insights.js','trading-screener.js','linked-prices.js','trading-math.js','office-13f.js','manager-model.js','office-discovery.js','discovery-math.js','office-positioning.js','office-signals.js','office-transport.js','office-discovery.css','office-sky.js','office-textures.js','three-camera.js','office-swarm.js','quill-points.js','simulator-ui.js','simulator-math.js','simulator-evidence.js','simulator.css','lab-workbench.js','lab-scenarios.js','lab-workbench.css','overview-console.css','office-console.css','office-shell.css','sheet-host.js','sheet-macro-page.js','sheet-macro-map.js','office-trace.js','sheet-macro-sections.js','sheet-macro-calendar.js','sheet-macro.css','macro-map-data.js','sheet-markets-page.js','sheet-markets-desks.js','sheet-markets-lead.js','sheet-views.js','sheet-markets.css','sheet-skin.js','sheet-skin.css','sheet-records-page.js','sheet-records-sections.js','sheet-records.css','sheet-portfolio-page.js','sheet-portfolio.css'].forEach(f=>files.add(f));
// Longhand identity layer and its self-hosted fonts (OFL).
['office-identity.css','fonts/instrument-sans-latin.woff2','fonts/hanken-grotesk-latin.woff2','fonts/source-serif-latin.woff2','fonts/schibsted-grotesk-latin.woff2','fonts/ibm-plex-sans-latin.woff2','fonts/ibm-plex-mono-400-latin.woff2','fonts/ibm-plex-mono-500-latin.woff2'].forEach(f=>files.add(f));
['macro-atlas.js','macro-atlas-data.js','macro-atlas-labels.js','macro-atlas.css','office-visual-system.css','motion-system.js'].forEach(f=>files.add(f));
['chart-typography.js','macro-forecast.js','macro-forecast-ui.js','macro-indicators-contract.js','macro-indicators-ui.js','macro-chart.js','macro-context-contract.js','macro-context-math.js','macro-context-ui.js','macro-context.css'].forEach(f=>files.add(f));
['macro-releases-contract.js','macro-releases-ui.js','source-freshness.js','macro-extended-contract.js','macro-extended-ui.js','macro-navigation.js','macro-briefing.js','macro-winds.js'].forEach(f=>files.add(f));
['source-integrity.js','source-integrity-ui.js','idx-primary-ui.js','idr-valuation.js','idx-quant-context.js','valuation-analysis.js','valuation-analysis-ui.js'].forEach(f=>files.add(f));
files.add('chart-design.css');files.add('reading-details.js');files.add('fx-history-contract.js');files.add('rooms.css');files.add('workflow-continuity.js');
files.add('macro-cycle.js');files.add('workspace-navigation.js');files.add('workspace-refinement.css');
['research-layout.js','research-lab.js','research-lab.css'].forEach(f=>files.add(f));
files.add('research-intent.js');files.add('quant-charts.js');files.add('workspace-shell.js');files.add('workspace-shell.css');
['macro-ui.js','macro-contract.js','macro.css','macro-visuals.js','macro-map-data.js','market-view.js','market-history-contract.js'].forEach(f=>files.add(f));
files.add('idx-msn-ui.js');files.add('idx-msn-contract.js');
files.add('encrypted-backup.js');files.add('secure-workspace.js');files.add('secure-workspace-crypto.js');
files.add('sec-fundamentals-contract.js');files.add('official-fundamentals.js');
files.add('official-rates.js');files.add('official-rates-contract.js');
files.add('quant-navigation.js');
['investment-context.js','investment-brief.js','investment-flow.js','workspace-health.js','stock-comparison.js','quant-mode.js','manual-archive.js','workspace-preferences.js','workspace-scope.js','continuity-store.js','data-status.js','drafts.js','complete-backup.js','prediction-math.js','prediction-ui.js','ticker-summary.js'].forEach(f=>files.add(f));
['market-intelligence.js','market-intelligence.css','market-scan.js','stock-tools.js','daily-changes.js','sector-rotation.js','market-watchlist.js','market-monitor.js','smart-screener.js','strategy-book.js','research-tools.js','market-models.js','market-insights.js','signal-math.js','stock-signals.js','signal-performance.js','signal-evidence.js','model-comparison.js','model-comparison.css','equity-benchmark.js','shrinkage-forecast.js','ensemble-results.js','ensemble-schedule.js','ensemble-shift.js','ensemble-forecast.js','rise-probability.js','forecast-panel.js','forecast-panel.css','adaptive-forecast.js','advanced-math.js','advanced-worker.js','advanced-storage.js','advanced-ui.js'].forEach(f=>files.add(f));
files.add('research-history.js');
['auto-valuation-math.js','auto-valuation-ui.js','public-quote-contract.js','ticker-study.js','ticker-storage.js','ticker-ui.js','research-math.js','research-ui.js','atlas-math.js','atlas-ui.js','atlas.css','quant-math.js','quant-contract.js','quant-history.js','analysis-contract.js','quant-ui.js','office-storage.js','office-extensions.js','office-workflows.js'].forEach(f=>files.add(f));
['model-accountability.js','portfolio-performance.js','performance-ui.js','research-workspace.css','quarterly-regime.js','private-vault-client.js','private-vault-ui.js'].forEach(f=>files.add(f));
['portfolio-events.js','portfolio-reconciliation.js','portfolio-signals.js','portfolio-csv.js','portfolio-tools-ui.js','prediction-review.js','data-coverage.js','data-coverage-ui.js','portfolio-close-prices.js','portfolio-prices-ui.js','data-workflows.css'].forEach(f=>files.add(f));
observationAssets.forEach(name=>files.add(name));
let local;
if(port===4174){files.add('valuation-example.json');files.add('flowless-example.json');}
['market-data-contract.js','market-data-adapters.js','market-data-research.js','market-data-worker.js','market-data-storage.js','market-data-service.js','market-data-ui.js','market-data.css'].forEach(f=>files.add(f));
const types = {'.html':'text/html','.css':'text/css','.js':'text/javascript','.svg':'image/svg+xml','.json':'application/json','.woff2':'font/woff2','.webp':'image/webp'};
const server=http.createServer(async(req,res)=>{
  let url;try{if(!req.url?.startsWith('/')||req.url.startsWith('//'))throw Error('Invalid local path');url=new URL(req.url,'http://localhost');}catch{res.writeHead(400);return res.end('Invalid request path');}
  const allowedHosts=new Set([`127.0.0.1:${port}`,`localhost:${port}`]);
  if(!allowedHosts.has(req.headers.host)){res.writeHead(403);return res.end('Local host required');}
  if(await local.handle(req,res,url))return;
  if(req.method!=='GET'){res.writeHead(405,{'Allow':'GET'});return res.end('Read-only server');}
  if(url.pathname.startsWith('/api/market/')){
    res.setHeader('Content-Type','application/json');res.setHeader('Cache-Control','no-store');res.setHeader('X-Content-Type-Options','nosniff');
    const allowedOrigins=new Set([`http://127.0.0.1:${port}`,`http://localhost:${port}`]);
    if(req.headers['sec-fetch-site']==='cross-site'||req.headers.origin&&!allowedOrigins.has(req.headers.origin)){res.writeHead(403);return res.end(JSON.stringify({error:'Use the local office page for market reads.'}));}
    try{
      let value;
      if(url.pathname==='/api/market/history')value=await readMarketHistories();
      else if(url.pathname==='/api/market/macro/snapshot')value=await readMacroSnapshot();
      else if(url.pathname==='/api/market/idx-msn/symbols')value={tickers:await localMsnSymbols(),source:'Pinned IDX/MSN mapping; listing does not guarantee current data.'};
      else if(url.pathname==='/api/market/idx-msn/read')value=await readLocalMsn(url.searchParams.get('symbol'));
      else if(url.pathname==='/api/market/flowless/status')value=await readFlowlessStatus();
      else if(url.pathname==='/api/market/flowless/price')value=await readFlowlessPrice(url.searchParams.get('symbol'),url.searchParams.get('asOf'));
      else if(url.pathname==='/api/market/us/price')value=await localUsPrice(url.searchParams.get('symbol'));
      else if(url.pathname==='/api/market/category/price')value=await readMarketSnapshot(url.searchParams.get('category'),url.searchParams.get('symbol'));
      else{res.writeHead(404);return res.end(JSON.stringify({error:'Unknown market-data route.'}));}
      return res.end(JSON.stringify(value));
    }catch(error){if(url.pathname==='/api/market/history'){res.writeHead(502);return res.end(JSON.stringify({error:'Historical collection unavailable. No substitute observations were used.'}));}
      if(url.pathname==='/api/market/macro/snapshot'){res.writeHead(502);return res.end(JSON.stringify({error:'Macro collection unavailable. No substitute observations were used.'}));}if(url.pathname.startsWith('/api/market/idx-msn/')){res.writeHead(error.status||502);return res.end(JSON.stringify({error:error.message}));}res.writeHead(502);return res.end(JSON.stringify({error:error.name==='TimeoutError'?'Flowless read timed out. Keep its local server running on port 8000.':error.name==='TypeError'?'Flowless is unavailable. Start its existing local server on port 8000; no ingestion is triggered by Longhand Office.':error.message}));}
  }
  if(url.pathname==='/data/market.json'){
    try{
      const dir=path.join(root,'.pages-data'),market=JSON.parse(await readFile(path.join(dir,'market.json'),'utf8'));
      const {attachSeries}=await import('./data-coverage.mjs');
      await attachSeries(dir,market);
      res.writeHead(200,{'Content-Type':'application/json','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});
      return res.end(JSON.stringify(market));
    }catch{res.writeHead(503);return res.end('Public snapshot unavailable.');}
  }
  if(url.pathname==='/data/fx-history.json'){
    if(req.headers['sec-fetch-site']==='cross-site'||req.headers.origin&&![`http://127.0.0.1:${port}`,`http://localhost:${port}`].includes(req.headers.origin)){res.writeHead(403);return res.end('Use the local office page for market reads.');}
    try{const value=await readFxHistory();res.writeHead(200,{'Content-Type':'application/json','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});return res.end(JSON.stringify(value));}catch{res.writeHead(503);return res.end('Currency history unavailable.');}
  }
  // Only generated public data is readable here; workspace/vault files remain outside this allowlist.
  if(/^\/data\/(leaderboard\.json|screener\.json|forward\.json|data-coverage\.json|series-recovery\.json|manifest\.json|fundamentals\.json|sec-fundamentals\.json|idx-primary\.json|source-integrity\.json|official-rates\.json|macro\.json|macro-context\.json|macro-releases\.json|macro-extended\.json|macro-indicators\.json|fx-history\.json|market-history\.json|history\/(US|IDX)-[A-Z]{1,6}(?:-(?:[A-Z]|P[A-Z]|WT|WTA|UN|RI))?\.json)$/.test(url.pathname)){
    try{const body=await readFile(url.pathname==='/data/screener.json'?path.join(root,'dist','office','data','screener.json'):path.join(root,'.pages-data',url.pathname.slice(6)));res.writeHead(200,{'Content-Type':'application/json','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});return res.end(body);}catch{res.writeHead(404);return res.end('Public snapshot unavailable.');}
  }
  const name = url.pathname.slice(1) || 'index.html';
  if(await serveObservations(req,res,url,name))return;
  if(url.pathname==='/data/quote-sessions.json'){
    const body=await readFile(path.join(root,'dist','office','data','quote-sessions.json')).catch(()=>readFile(path.join(root,'sources','nasdaq-etf-sessions.json')));
    res.writeHead(200,{'Content-Type':'application/json','Cache-Control':'no-store'});return res.end(body);
  }
  if(url.pathname==='/data/world-indices.json'){
    try{const body=await readFile(path.join(root,'sources','world-indices.json'));res.writeHead(200,{'Content-Type':'application/json','Cache-Control':'no-store'});return res.end(body);}
    catch{res.writeHead(404);return res.end('Unavailable');}
  }
  if(url.pathname==='/data/ensemble-review.json'){
    const {serveEnsembleReview}=await import('./ensemble-forward.mjs');
    return serveEnsembleReview(req,res);
  }
  if(url.pathname==='/data/signal-history.json'){
    try{
      const body=await readFile(path.join(root,'dist','office','data','signal-history.json')).catch(async err=>{
        if(err.code!=='ENOENT')throw err;
        const {records}=JSON.parse(await readFile(path.join(root,'sources','signal-replays.json')));
        const at=records.flatMap(r=>Object.values(r.points).map(p=>p.stamp)).sort().at(-1);
        return JSON.stringify({version:1,at,records});
      });
      res.writeHead(200,{'Content-Type':'application/json','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});
      return res.end(body);
    }catch{res.writeHead(503);return res.end('Signal history unavailable.');}
  }
  if(url.pathname==='/data/market-scan.json'){
    try{
      const body=await readLocalScan();
      res.writeHead(200,{'Content-Type':'application/json','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});
      return res.end(body);
    }catch{res.writeHead(503);return res.end('Market scan unavailable.');}
  }
  if(url.pathname==='/data/market-intelligence.json'){
    try{
      const body=await readLocalIntelligence();
      res.writeHead(200,{'Content-Type':'application/json','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});
      return res.end(body);
    }catch{res.writeHead(503);return res.end('Matching market context unavailable.');}
  }
  if(url.pathname==='/data/overview.json'){
    try{const body=await readLocalOverview();res.writeHead(200,{'Content-Type':'application/json','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});return res.end(body);}catch{res.writeHead(404);return res.end('Public overview snapshot unavailable.');}
  }
  // Native price-refresh buckets (00-7f), written beside the public snapshot by scripts/native-prices-data.mjs.
  const bucket=/^data\/native-prices\/([0-7][0-9a-f])\.json$/.exec(name);
  if(bucket){try{const body=await readFile(path.join(root,'.pages-data','native-prices',bucket[1]+'.json'));res.writeHead(200,{'Content-Type':'application/json','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});return res.end(body);}catch{res.writeHead(404);return res.end('Price-refresh publication unavailable.');}}
  // Ported sheets read their data as JSON. Locally the sheets rebuilt from the current snapshot are preferred
  // (.pages-data/sheet-data, written by buildSheetData in scripts/sheet-data.mjs); without them, the committed design
  // snapshot (design/preview/*.js, window.NAME=...) is used. The Pages build regenerates them on every deploy.
  const json={'Content-Type':'application/json','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'};
  const history=/^sheet-data\/mk\/([A-Za-z0-9_.-]+\.json)$/.exec(name);
  if(history){try{const body=await readFile(path.join(root,'.pages-data','sheet-data','mk',history[1])).catch(()=>readFile(path.join(root,'design','preview','mk',history[1])));res.writeHead(200,json);return res.end(body);}catch{res.writeHead(404);return res.end('Instrument history unavailable.');}}
  const sheet=/^sheet-data\/(countries|macro-sheet|cycles|calendar|markets-sheet|records-sheet)\.json$/.exec(name);
  if(sheet){try{const fresh=await readFile(path.join(root,'.pages-data','sheet-data',sheet[1]+'.json'),'utf8').then(t=>(JSON.parse(t),t),()=>null);if(fresh){res.writeHead(200,json);return res.end(fresh);}
   const text=await readFile(path.join(root,'design','preview',sheet[1]+'.js'),'utf8'),start=text.search(/window\.[A-Z]+=/),body=text.slice(text.indexOf('=',start)+1).trim().replace(/;$/,'');JSON.parse(body);res.writeHead(200,json);return res.end(body);}catch{res.writeHead(404);return res.end('Sheet data unavailable.');}}
  // The Overview's architectural model: Blender frames kept once, in design/preview/frames, and served under model/.
  if(/^model\/build-(light|dark)(-(\d{2}|final)\.webp|\.json)$/.test(name)){
    try{const body=await readFile(path.join(root,'design','preview','frames',name.slice(6)));res.writeHead(200,{'Content-Type':types[path.extname(name)],'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});return res.end(body);}catch{res.writeHead(404);return res.end('Not found');}
  }
  if (!files.has(name)) {res.writeHead(404);return res.end('Not found');}
  try {const body=await readFile(path.join(root,name));res.writeHead(200,{'Content-Type':types[path.extname(name)],'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','Content-Security-Policy':"default-src 'self'; connect-src 'self' https://api.coingecko.com wss://streamer.finance.yahoo.com https: http://127.0.0.1:4176 http://localhost:4176; frame-src https://s.tradingview.com https://www.tradingview-widget.com; style-src 'self'; script-src 'self'; img-src 'self' data:; frame-ancestors 'none'; base-uri 'none'; form-action 'self'"});res.end(body);}catch{res.writeHead(500);res.end('Unable to read app file');}
});
server.on('error',error=>{console.error(error.code==='EADDRINUSE'?'Longhand Office is already running on port '+port+'. Existing records and jobs were not reopened.':error.message);process.exitCode=1;});
server.listen(port,'127.0.0.1',()=>{
 try{local=createLocalAPI(port);console.log(`Longhand Office: http://127.0.0.1:${port}`);}
 catch(error){console.error('Unable to open the local office vault: '+error.message);server.close();process.exitCode=1;}
});
